import { Prisma, type AttendanceStatus } from '../../generated/prisma/client';
import { prisma, toDateKey, toDbDate } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { requireManage, requireUser, type AuthUser } from '../../shared/auth';
import { writeAuditLog } from '../../shared/audit';
import { HOMEROOM_PERIOD, studentFullName } from '../../shared/format';
import type { EnrollFaceInput, ListCheckInsQuery } from './model';

/**
 * Euclidean distance under which two face-api.js descriptors count as the same person. face-api's own default is 0.6;
 * 0.5 trades a few "not recognized, try again" for fewer wrong matches. Override with FACE_MATCH_THRESHOLD.
 */
const DEFAULT_MATCH_THRESHOLD = 0.5;
/** When the second-closest student is this close to the best one, the scan is too ambiguous to trust. */
const AMBIGUITY_MARGIN = 0.04;
/** Enrolled faces are cached in memory; enrolling/removing clears it at once, other changes show up within this time. */
const CACHE_TTL_MS = 60_000;

const matchThreshold = () => {
	const value = Number(process.env.FACE_MATCH_THRESHOLD);
	return Number.isFinite(value) && value > 0 && value < 2 ? value : DEFAULT_MATCH_THRESHOLD;
};

type CachedProfile = { studentId: string; descriptors: Float32Array[] };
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
	let best: { studentId: string; distance: number } | null = null;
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
			best = { studentId: profile.studentId, distance };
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

	/** Enrolled faces of students still at school. */
	private static async loadProfiles() {
		if (profileCache && profileCache.expiresAt > Date.now()) {
			return profileCache.profiles;
		}
		const rows = await prisma.faceProfile.findMany({
			where: { student: { status: 'ACTIVE' } },
			select: { studentId: true, descriptors: true }
		});
		const profiles = rows.map((row) => ({
			studentId: row.studentId,
			descriptors: (row.descriptors as number[][]).map((descriptor) => Float32Array.from(descriptor))
		}));
		profileCache = { profiles, expiresAt: Date.now() + CACHE_TTL_MS };
		return profiles;
	}

	static async listEnrollments(user: AuthUser | null, classroomId: string) {
		requireUser(user);
		const rows = await prisma.faceProfile.findMany({
			where: { student: { classroomId } },
			select: { studentId: true, descriptors: true, enrolledByName: true, updatedAt: true }
		});
		return rows.map((row) => ({
			studentId: row.studentId,
			photoCount: (row.descriptors as number[][]).length,
			enrolledByName: row.enrolledByName,
			updatedAt: row.updatedAt.toISOString()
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
			const data = { descriptors: input.descriptors, enrolledById: actor.id, enrolledByName: actor.name };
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

	/** Late once the homeroom period (or the first period of the day) has started; no periods set = never late. */
	private static async statusAt(now: Date): Promise<AttendanceStatus> {
		const periods = await prisma.period.findMany({ orderBy: { number: 'asc' } });
		const start = (periods.find((period) => period.number === HOMEROOM_PERIOD) ?? periods[0])?.start;
		return start && toBangkokTime(now) > start ? 'LATE' : 'PRESENT';
	}

	/** One scan from the gate device: match the face, then record the student's arrival (once a day). */
	static async scan(user: AuthUser | null, descriptor: number[]) {
		const actor = requireUser(user);
		assertFiniteDescriptors([descriptor]);
		const match = findBestMatch(descriptor, await FaceService.loadProfiles(), matchThreshold());
		if (!match.matched) {
			return match;
		}
		const student = await prisma.student.findUnique({
			where: { id: match.studentId },
			include: { classroom: { select: { name: true } } }
		});
		if (!student || student.status !== 'ACTIVE') {
			FaceService.clearCache();
			return { matched: false as const, reason: 'unknown' as const };
		}

		const now = new Date();
		const date = toDbDate(toBangkokDateKey(now));
		let alreadyCheckedIn = false;
		let checkIn = await prisma.gateCheckIn.findUnique({ where: { studentId_date: { studentId: student.id, date } } });
		if (checkIn) {
			alreadyCheckedIn = true;
		} else {
			try {
				checkIn = await prisma.gateCheckIn.create({
					data: {
						studentId: student.id,
						classroomId: student.classroomId,
						date,
						checkedInAt: now,
						status: await FaceService.statusAt(now),
						distance: match.distance,
						recordedByRole: actor.role,
						recordedById: actor.id,
						recordedByName: actor.name
					}
				});
			} catch (error) {
				// Two scans of the same student at once: the other one recorded the arrival first.
				if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
					throw error;
				}
				alreadyCheckedIn = true;
				checkIn = await prisma.gateCheckIn.findUniqueOrThrow({ where: { studentId_date: { studentId: student.id, date } } });
			}
		}
		return {
			matched: true as const,
			alreadyCheckedIn,
			distance: Math.round(match.distance * 1000) / 1000,
			student: {
				id: student.id,
				code: student.code,
				number: student.number,
				name: studentFullName(student),
				nickname: student.nickname,
				classroomId: student.classroomId,
				classroomName: student.classroom.name,
				hasAvatar: Boolean(student.avatarMimeType)
			},
			checkIn: { status: checkIn.status.toLowerCase(), checkedInAt: checkIn.checkedInAt.toISOString() }
		};
	}

	static async listCheckIns(user: AuthUser | null, query: ListCheckInsQuery) {
		requireUser(user);
		const date = toDbDate(query.date ?? toBangkokDateKey(new Date()));
		const rows = await prisma.gateCheckIn.findMany({
			where: { date, ...(query.classroomId ? { classroomId: query.classroomId } : {}) },
			include: { student: { include: { classroom: { select: { name: true } } } } },
			orderBy: { checkedInAt: 'desc' }
		});
		return {
			date: toDateKey(date),
			checkIns: rows.map((row) => ({
				id: row.id,
				studentId: row.studentId,
				code: row.student.code,
				number: row.student.number,
				name: studentFullName(row.student),
				classroomId: row.classroomId,
				classroomName: row.student.classroom.name,
				status: row.status.toLowerCase(),
				checkedInAt: row.checkedInAt.toISOString(),
				recordedByName: row.recordedByName
			}))
		};
	}
}
