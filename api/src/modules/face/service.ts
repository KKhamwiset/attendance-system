import { requireFeature } from '../../shared/departments';
import { Prisma, type AttendanceStatus } from '../../generated/prisma/client';
import { prisma, toDateKey, toDbDate } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { requireManage, requireUser, type AuthUser } from '../../shared/auth';
import { writeAuditLog } from '../../shared/audit';
import { HOMEROOM_PERIOD, studentFullName } from '../../shared/format';
import { CURRENT_FACE_MODEL, type EnrollFaceInput, type ListCheckInsQuery } from './model';

/**
 * Euclidean distance under which two SFace embeddings (length 1) count as the same person; 1.0 = cosine similarity 0.5.
 * On LFW (gate simulation, 3 photos enrolled per person, 2026-12-15) 1.0 recognised 98.7% of visits and let in 0.7% of
 * strangers; 0.96 lets in 0.3% but turns away 2.3%. Override with FACE_MATCH_THRESHOLD.
 */
const DEFAULT_MATCH_THRESHOLD = 1.0;
/** When the second-closest student is this close to the best one, the scan is too ambiguous to trust. */
const AMBIGUITY_MARGIN = 0.04;
/** Enrolled faces are cached in memory; enrolling/removing clears it at once, other changes show up within this time. */
const CACHE_TTL_MS = 60_000;

const matchThreshold = () => {
	const value = Number(process.env.FACE_MATCH_THRESHOLD);
	return Number.isFinite(value) && value > 0 && value < 2 ? value : DEFAULT_MATCH_THRESHOLD;
};

export type PersonKind = 'student' | 'teacher';
type CachedProfile = { kind: PersonKind; id: string; descriptors: Float32Array[] };
let profileCache: { profiles: CachedProfile[]; expiresAt: number } | null = null;

const toBangkokDateKey = (now: Date) => now.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
const toBangkokTime = (now: Date) => now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function faceDistance(first: ArrayLike<number>, second: ArrayLike<number>) {
	let sum = 0;
	for (let index = 0; index < first.length; index++) {
		const difference = first[index]! - second[index]!;
		sum += difference * difference;
	}
	return Math.sqrt(sum);
}

/** Closest enrolled student to the descriptor, or why there is none. Pure, so it is unit-tested on its own. */
export function findBestMatch(descriptor: ArrayLike<number>, profiles: CachedProfile[], threshold = DEFAULT_MATCH_THRESHOLD) {
	let best: { kind: PersonKind; id: string; distance: number } | null = null;
	let runnerUp = Number.POSITIVE_INFINITY;
	for (const profile of profiles) {
		let distance = Number.POSITIVE_INFINITY;
		for (const enrolled of profile.descriptors) {
			distance = Math.min(distance, faceDistance(descriptor, enrolled));
		}
		if (!best || distance < best.distance) {
			if (best) {
				runnerUp = best.distance;
			}
			best = { kind: profile.kind, id: profile.id, distance };
		} else if (distance < runnerUp) {
			runnerUp = distance;
		}
	}
	if (!best || best.distance >= threshold) {
		return { matched: false as const, reason: 'unknown' as const };
	}
	if (runnerUp < threshold && runnerUp - best.distance < AMBIGUITY_MARGIN) {
		return { matched: false as const, reason: 'ambiguous' as const };
	}
	return { matched: true as const, ...best };
}

function assertFiniteDescriptors(descriptors: number[][]) {
	if (descriptors.some((descriptor) => descriptor.some((value) => !Number.isFinite(value)))) {
		throw new HttpError(400, 'ข้อมูลใบหน้าไม่ถูกต้อง — ลองถ่ายใหม่อีกครั้ง');
	}
}

export abstract class FaceService {
	static clearCache() {
		profileCache = null;
	}

	/** Enrolled faces of students still at school, and of teachers. */
	private static async loadProfiles() {
		if (profileCache && profileCache.expiresAt > Date.now()) {
			return profileCache.profiles;
		}
		const [studentRows, teacherRows] = await Promise.all([
			prisma.faceProfile.findMany({ where: { model: CURRENT_FACE_MODEL, student: { status: 'ACTIVE' } }, select: { studentId: true, descriptors: true } }),
			prisma.teacherFaceProfile.findMany({ where: { model: CURRENT_FACE_MODEL }, select: { teacherId: true, descriptors: true } })
		]);
		const toFloats = (descriptors: unknown) => (descriptors as number[][]).map((descriptor) => Float32Array.from(descriptor));
		const profiles: CachedProfile[] = [
			...studentRows.map((row) => ({ kind: 'student' as const, id: row.studentId, descriptors: toFloats(row.descriptors) })),
			...teacherRows.map((row) => ({ kind: 'teacher' as const, id: row.teacherId, descriptors: toFloats(row.descriptors) }))
		];
		profileCache = { profiles, expiresAt: Date.now() + CACHE_TTL_MS };
		return profiles;
	}

	static async listEnrollments(user: AuthUser | null, classroomId: string) {
		requireUser(user);
		const rows = await prisma.faceProfile.findMany({
			where: { student: { classroomId } },
			select: { studentId: true, descriptors: true, model: true, enrolledByName: true, updatedAt: true }
		});
		return rows.map((row) => ({
			studentId: row.studentId,
			photoCount: (row.descriptors as number[][]).length,
			enrolledByName: row.enrolledByName,
			updatedAt: row.updatedAt.toISOString(),
			needsReenroll: row.model !== CURRENT_FACE_MODEL
		}));
	}

	/** Admin or the student's homeroom teacher; replaces any earlier enrollment. */
	static async enroll(user: AuthUser | null, studentId: string, input: EnrollFaceInput) {
		const student = await prisma.student.findUnique({ where: { id: studentId } });
		if (!student) {
			throw new HttpError(404, 'ไม่พบนักเรียน');
		}
		const actor = await requireManage(user, student.classroomId);
		assertFiniteDescriptors(input.descriptors);
		const name = studentFullName(student);
		await prisma.$transaction(async (transaction) => {
			const data = { descriptors: input.descriptors, model: input.model, enrolledById: actor.id, enrolledByName: actor.name };
			await transaction.faceProfile.upsert({ where: { studentId }, create: { studentId, ...data }, update: data });
			await writeAuditLog(
				actor,
				{
					action: 'face.enroll',
					summary: `ลงทะเบียนใบหน้า ${name} (${input.descriptors.length} รูป, ยืนยันการได้รับความยินยอมแล้ว)`,
					classroomId: student.classroomId,
					details: { studentId, photoCount: input.descriptors.length }
				},
				transaction
			);
		});
		FaceService.clearCache();
		return { studentId, photoCount: input.descriptors.length };
	}

	static async removeEnrollment(user: AuthUser | null, studentId: string) {
		const student = await prisma.student.findUnique({ where: { id: studentId } });
		if (!student) {
			throw new HttpError(404, 'ไม่พบนักเรียน');
		}
		const actor = await requireManage(user, student.classroomId);
		await prisma.$transaction(async (transaction) => {
			await transaction.faceProfile.delete({ where: { studentId } });
			await writeAuditLog(
				actor,
				{ action: 'face.delete', summary: `ลบข้อมูลใบหน้า ${studentFullName(student)}`, classroomId: student.classroomId, details: { studentId } },
				transaction
			);
		});
		FaceService.clearCache();
		return { ok: true };
	}

	static async listTeacherEnrollments(user: AuthUser | null) {
		requireUser(user);
		const rows = await prisma.teacherFaceProfile.findMany({
			select: { teacherId: true, descriptors: true, model: true, enrolledByName: true, updatedAt: true }
		});
		return rows.map((row) => ({
			teacherId: row.teacherId,
			photoCount: (row.descriptors as number[][]).length,
			enrolledByName: row.enrolledByName,
			updatedAt: row.updatedAt.toISOString(),
			needsReenroll: row.model !== CURRENT_FACE_MODEL
		}));
	}

	/** Admin for any teacher; a teacher only for their own face. */
	private static requireTeacherFaceManager(user: AuthUser | null, teacherId: string) {
		const actor = requireUser(user);
		if (actor.role !== 'ADMIN' && actor.teacherId !== teacherId) {
			throw new HttpError(403, 'ลงทะเบียนใบหน้าครูได้เฉพาะของตัวเอง (หรือผู้ดูแลระบบ)');
		}
		return actor;
	}

	static async enrollTeacher(user: AuthUser | null, teacherId: string, input: EnrollFaceInput) {
		const actor = FaceService.requireTeacherFaceManager(user, teacherId);
		const teacher = await prisma.teacher.findUnique({ where: { id: teacherId }, select: { id: true, name: true } });
		if (!teacher) {
			throw new HttpError(404, 'ไม่พบครู');
		}
		assertFiniteDescriptors(input.descriptors);
		await prisma.$transaction(async (transaction) => {
			const data = { descriptors: input.descriptors, model: input.model, enrolledById: actor.id, enrolledByName: actor.name };
			await transaction.teacherFaceProfile.upsert({ where: { teacherId }, create: { teacherId, ...data }, update: data });
			await writeAuditLog(
				actor,
				{
					action: 'face.enroll',
					summary: `ลงทะเบียนใบหน้าครู ${teacher.name} (${input.descriptors.length} รูป, ยืนยันการได้รับความยินยอมแล้ว)`,
					details: { teacherId, photoCount: input.descriptors.length }
				},
				transaction
			);
		});
		FaceService.clearCache();
		return { teacherId, photoCount: input.descriptors.length };
	}

	static async removeTeacherEnrollment(user: AuthUser | null, teacherId: string) {
		const actor = FaceService.requireTeacherFaceManager(user, teacherId);
		const teacher = await prisma.teacher.findUnique({ where: { id: teacherId }, select: { name: true } });
		if (!teacher) {
			throw new HttpError(404, 'ไม่พบครู');
		}
		await prisma.$transaction(async (transaction) => {
			await transaction.teacherFaceProfile.delete({ where: { teacherId } });
			await writeAuditLog(actor, { action: 'face.delete', summary: `ลบข้อมูลใบหน้าครู ${teacher.name}`, details: { teacherId } }, transaction);
		});
		FaceService.clearCache();
		return { ok: true };
	}

	/** Late once the homeroom period (or the first period of the day) has started; no periods set = never late. */
	private static async statusAt(now: Date): Promise<AttendanceStatus> {
		const periods = await prisma.period.findMany({ orderBy: { number: 'asc' } });
		const start = (periods.find((period) => period.number === HOMEROOM_PERIOD) ?? periods[0])?.start;
		return start && toBangkokTime(now) > start ? 'LATE' : 'PRESENT';
	}

	/** One scan from the gate device: match the face, then record the arrival (once a day per person). */
	static async scan(user: AuthUser | null, descriptor: number[]) {
		const actor = requireFeature(requireUser(user), 'gateScan');
		assertFiniteDescriptors([descriptor]);
		const match = findBestMatch(descriptor, await FaceService.loadProfiles(), matchThreshold());
		if (!match.matched) {
			return match;
		}
		const now = new Date();
		const date = toDbDate(toBangkokDateKey(now));
		const recordedBy = { recordedByRole: actor.role, recordedById: actor.id, recordedByName: actor.name };
		const distance = Math.round(match.distance * 1000) / 1000;

		if (match.kind === 'teacher') {
			const teacher = await prisma.teacher.findUnique({ where: { id: match.id }, select: { id: true, name: true, avatarMimeType: true } });
			if (!teacher) {
				FaceService.clearCache();
				return { matched: false as const, reason: 'unknown' as const };
			}
			const where = { teacherId_date: { teacherId: teacher.id, date } };
			const { record, alreadyCheckedIn } = await FaceService.recordOnce(
				() => prisma.teacherCheckIn.findUnique({ where }),
				async () =>
					prisma.teacherCheckIn.create({
						data: { teacherId: teacher.id, date, checkedInAt: now, status: await FaceService.statusAt(now), distance: match.distance, ...recordedBy }
					})
			);
			return {
				matched: true as const,
				alreadyCheckedIn,
				distance,
				person: { kind: 'teacher' as const, id: teacher.id, name: teacher.name, nickname: null, code: null, number: null, classroomId: null, classroomName: null, hasAvatar: Boolean(teacher.avatarMimeType) },
				checkIn: { status: record.status.toLowerCase(), checkedInAt: record.checkedInAt.toISOString() }
			};
		}

		const student = await prisma.student.findUnique({ where: { id: match.id }, include: { classroom: { select: { name: true } } } });
		if (!student || student.status !== 'ACTIVE') {
			FaceService.clearCache();
			return { matched: false as const, reason: 'unknown' as const };
		}
		const where = { studentId_date: { studentId: student.id, date } };
		const { record, alreadyCheckedIn } = await FaceService.recordOnce(
			() => prisma.gateCheckIn.findUnique({ where }),
			async () =>
				prisma.gateCheckIn.create({
					data: { studentId: student.id, classroomId: student.classroomId, date, checkedInAt: now, status: await FaceService.statusAt(now), distance: match.distance, ...recordedBy }
				})
		);
		return {
			matched: true as const,
			alreadyCheckedIn,
			distance,
			person: {
				kind: 'student' as const,
				id: student.id,
				name: studentFullName(student),
				nickname: student.nickname,
				code: student.code,
				number: student.number,
				classroomId: student.classroomId,
				classroomName: student.classroom.name,
				hasAvatar: Boolean(student.avatarMimeType)
			},
			checkIn: { status: record.status.toLowerCase(), checkedInAt: record.checkedInAt.toISOString() }
		};
	}

	/** The day's first arrival wins: return the existing one, else create it (a parallel scan losing the race reads the winner). */
	private static async recordOnce<T extends { status: AttendanceStatus; checkedInAt: Date }>(find: () => Promise<T | null>, create: () => Promise<T>) {
		const existing = await find();
		if (existing) {
			return { record: existing, alreadyCheckedIn: true };
		}
		try {
			return { record: await create(), alreadyCheckedIn: false };
		} catch (error) {
			if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
				throw error;
			}
			const winner = await find();
			if (!winner) {
				throw error;
			}
			return { record: winner, alreadyCheckedIn: true };
		}
	}

	/** The day's arrivals, newest first: students (optionally one room) and, without a room filter, teachers. */
	static async listCheckIns(user: AuthUser | null, query: ListCheckInsQuery) {
		requireFeature(requireUser(user), 'gateScan');
		const date = toDbDate(query.date ?? toBangkokDateKey(new Date()));
		const [studentRows, teacherRows] = await Promise.all([
			prisma.gateCheckIn.findMany({
				where: { date, ...(query.classroomId ? { classroomId: query.classroomId } : {}) },
				include: { student: { include: { classroom: { select: { name: true } } } } }
			}),
			query.classroomId ? Promise.resolve([]) : prisma.teacherCheckIn.findMany({ where: { date }, include: { teacher: { select: { name: true } } } })
		]);
		const checkIns = [
			...studentRows.map((row) => ({
				id: row.id,
				kind: 'student' as const,
				personId: row.studentId,
				code: row.student.code,
				number: row.student.number,
				name: studentFullName(row.student),
				classroomId: row.classroomId,
				classroomName: row.student.classroom.name,
				status: row.status.toLowerCase(),
				checkedInAt: row.checkedInAt.toISOString(),
				recordedByName: row.recordedByName
			})),
			...teacherRows.map((row) => ({
				id: row.id,
				kind: 'teacher' as const,
				personId: row.teacherId,
				code: null,
				number: null,
				name: row.teacher.name,
				classroomId: null,
				classroomName: null,
				status: row.status.toLowerCase(),
				checkedInAt: row.checkedInAt.toISOString(),
				recordedByName: row.recordedByName
			}))
		].sort((first, second) => second.checkedInAt.localeCompare(first.checkedInAt));
		return { date: toDateKey(date), checkIns };
	}
}
