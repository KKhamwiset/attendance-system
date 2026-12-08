import { randomBytes } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client';
import { prisma, toDateKey, toDbDate, toDbDateRange } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { requireManage, requireSignedIn, requireUser, type AuthUser } from '../../shared/auth';
import { writeAuditLog } from '../../shared/audit';
import { studentSelect, toStudentDto } from '../../shared/mappers';
import { formatThaiDate, studentFullName } from '../../shared/format';
import { readImageUpload } from '../../shared/images';
import { deleteObject, getObject, putObject } from '../../shared/object-storage';
import { LineService } from '../line/service';

export const BASE_BEHAVIOR_SCORE = 100;

const MIME_TO_EXT: Record<string, string> = {
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/webp': 'webp'
};

const behaviorInclude = {
	student: { select: studentSelect },
	classroom: { select: { id: true, name: true, grade: true, room: true } }
} as const;

type BehaviorRow = Prisma.BehaviorRecordGetPayload<{ include: typeof behaviorInclude }>;

function toBehaviorDto(row: BehaviorRow) {
	return {
		id: row.id,
		studentId: row.studentId,
		classroomId: row.classroomId,
		student: toStudentDto(row.student),
		classroom: row.classroom,
		date: toDateKey(row.date),
		points: row.points,
		category: row.category,
		reason: row.reason,
		hasPhoto: Boolean(row.photoKey),
		recordedByRole: row.recordedByRole,
		recordedById: row.recordedById,
		recordedByName: row.recordedByName,
		createdAt: row.createdAt.toISOString()
	};
}

async function assertCanEditRecord(user: AuthUser, record: { classroomId: string; recordedById: string }) {
	if (user.role === 'ADMIN' || record.recordedById === user.id) {
		return;
	}
	await requireManage(user, record.classroomId);
}

export abstract class BehaviorService {
	static async list(user: AuthUser | null, query: { classroomId?: string; studentId?: string; from?: string; to?: string }) {
		const signedInUser = requireSignedIn(user);
		if ((query.from && !query.to) || (!query.from && query.to)) {
			throw new HttpError(400, 'กรุณาระบุทั้งวันที่เริ่มต้นและวันที่สิ้นสุด');
		}

		let fromKey: string | null = query.from ?? null;
		let toKey: string | null = query.to ?? null;
		let termName: string | null = null;
		let dateFilter: Prisma.DateTimeFilter | undefined;

		if (fromKey && toKey) {
			const { from, to } = toDbDateRange(fromKey, toKey);
			dateFilter = { gte: from, lte: to };
			const matchingTerm = await prisma.academicTerm.findFirst({
				where: { startDate: from, endDate: to },
				select: { name: true }
			});
			termName = matchingTerm?.name ?? null;
		} else {
			const activeTerm = await prisma.academicTerm.findFirst({
				where: { isActive: true },
				select: { name: true, startDate: true, endDate: true }
			});
			if (activeTerm) {
				fromKey = toDateKey(activeTerm.startDate);
				toKey = toDateKey(activeTerm.endDate);
				termName = activeTerm.name;
				dateFilter = { gte: activeTerm.startDate, lte: activeTerm.endDate };
			}
		}

		const where: Prisma.BehaviorRecordWhereInput = {};
		if (dateFilter) {
			where.date = dateFilter;
		}
		if (signedInUser.role === 'STUDENT') {
			where.studentId = signedInUser.id;
		} else {
			if (query.classroomId) {
				where.classroomId = query.classroomId;
			}
			if (query.studentId) {
				where.studentId = query.studentId;
			}
		}

		const records = await prisma.behaviorRecord.findMany({
			where,
			include: behaviorInclude,
			orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
			take: 300
		});

		type SummaryEntry = {
			student: ReturnType<typeof toStudentDto>;
			classroom: { id: string; name: string; grade: number; room: string };
			baseScore: number;
			delta: number;
			currentScore: number;
			addCount: number;
			deductCount: number;
			recordCount: number;
		};

		const summaryMap = new Map<string, SummaryEntry>();

		// Seed students when scoped to a student or a specific classroom so students with 100 points still appear
		if (signedInUser.role === 'STUDENT') {
			const self = await prisma.student.findUnique({
				where: { id: signedInUser.id },
				select: { ...studentSelect, classroom: { select: { id: true, name: true, grade: true, room: true } } }
			});
			if (self) {
				const { classroom, ...studentFields } = self;
				summaryMap.set(self.id, {
					student: toStudentDto(studentFields),
					classroom,
					baseScore: BASE_BEHAVIOR_SCORE,
					delta: 0,
					currentScore: BASE_BEHAVIOR_SCORE,
					addCount: 0,
					deductCount: 0,
					recordCount: 0
				});
			}
		} else if (query.classroomId) {
			const roomStudents = await prisma.student.findMany({
				where: { classroomId: query.classroomId, status: 'ACTIVE' },
				select: { ...studentSelect, classroom: { select: { id: true, name: true, grade: true, room: true } } },
				orderBy: { number: 'asc' }
			});
			for (const student of roomStudents) {
				const { classroom, ...studentFields } = student;
				summaryMap.set(student.id, {
					student: toStudentDto(studentFields),
					classroom,
					baseScore: BASE_BEHAVIOR_SCORE,
					delta: 0,
					currentScore: BASE_BEHAVIOR_SCORE,
					addCount: 0,
					deductCount: 0,
					recordCount: 0
				});
			}
		}

		for (const row of records) {
			let entry = summaryMap.get(row.studentId);
			if (!entry) {
				entry = {
					student: toStudentDto(row.student),
					classroom: row.classroom,
					baseScore: BASE_BEHAVIOR_SCORE,
					delta: 0,
					currentScore: BASE_BEHAVIOR_SCORE,
					addCount: 0,
					deductCount: 0,
					recordCount: 0
				};
				summaryMap.set(row.studentId, entry);
			}
			entry.delta += row.points;
			entry.currentScore = Math.max(0, BASE_BEHAVIOR_SCORE + entry.delta);
			entry.recordCount += 1;
			if (row.points > 0) {
				entry.addCount += 1;
			} else if (row.points < 0) {
				entry.deductCount += 1;
			}
		}

		const summaries = [...summaryMap.values()].sort((first, second) => {
			if (first.currentScore !== second.currentScore) {
				return first.currentScore - second.currentScore;
			}
			if (first.classroom.grade !== second.classroom.grade) {
				return first.classroom.grade - second.classroom.grade;
			}
			if (first.classroom.room !== second.classroom.room) {
				return first.classroom.room.localeCompare(second.classroom.room, 'th', { numeric: true });
			}
			return first.student.number - second.student.number;
		});

		return {
			baseScore: BASE_BEHAVIOR_SCORE,
			from: fromKey,
			to: toKey,
			termName,
			records: records.map(toBehaviorDto),
			summaries
		};
	}

	static async create(
		user: AuthUser | null,
		body: {
			studentId: string;
			date: string;
			points: number;
			category: string;
			reason: string;
			notifyLine?: boolean;
		}
	) {
		const actor = requireUser(user);
		if (body.points === 0) {
			throw new HttpError(400, 'คะแนนต้องไม่เท่ากับ 0');
		}
		const category = body.category.trim();
		const reason = body.reason.trim();
		if (!category) {
			throw new HttpError(400, 'กรุณาระบุหมวดหมู่');
		}
		if (!reason) {
			throw new HttpError(400, 'กรุณาระบุรายละเอียด/เหตุผล');
		}
		const date = toDbDate(body.date);

		const student = await prisma.student.findUnique({
			where: { id: body.studentId },
			select: { ...studentSelect, status: true, classroom: { select: { id: true, name: true } } }
		});
		if (!student || student.status !== 'ACTIVE') {
			throw new HttpError(404, 'ไม่พบนักเรียนที่กำลังศึกษาอยู่');
		}

		const pointsText = body.points > 0 ? `+${body.points}` : `${body.points}`;
		const actionLabel = body.points > 0 ? 'เพิ่มคะแนนความประพฤติ' : 'ตัดคะแนนความประพฤติ';

		const created = await prisma.$transaction(async (transaction) => {
			const row = await transaction.behaviorRecord.create({
				data: {
					studentId: student.id,
					classroomId: student.classroomId,
					date,
					points: body.points,
					category,
					reason,
					recordedByRole: actor.role,
					recordedById: actor.id,
					recordedByName: actor.name
				},
				include: behaviorInclude
			});
			await writeAuditLog(
				actor,
				{
					action: 'behavior.create',
					summary: `${actionLabel} ${pointsText} คะแนน · ${studentFullName(student)} ห้อง ${student.classroom.name} (${category}: ${reason})`,
					classroomId: student.classroomId,
					details: { behaviorId: row.id, studentId: student.id, points: body.points, category, date: body.date }
				},
				transaction
			);
			return row;
		});

		if (body.notifyLine) {
			const activeTerm = await prisma.academicTerm.findFirst({
				where: { isActive: true },
				select: { startDate: true, endDate: true }
			});
			const agg = await prisma.behaviorRecord.aggregate({
				where: {
					studentId: student.id,
					...(activeTerm ? { date: { gte: activeTerm.startDate, lte: activeTerm.endDate } } : {})
				},
				_sum: { points: true }
			});
			const currentScore = Math.max(0, BASE_BEHAVIOR_SCORE + (agg._sum.points ?? 0));
			const message = [
				`${actionLabel} (${pointsText} คะแนน) · ห้อง ${student.classroom.name}`,
				`นักเรียน: ${studentFullName(student)} (เลขที่ ${student.number})`,
				`วันที่: ${formatThaiDate(date)}`,
				`หมวด: ${category}`,
				`รายละเอียด: ${reason}`,
				`คะแนนคงเหลือปัจจุบัน: ${currentScore} คะแนน`,
				`บันทึกโดย: ${actor.name}`
			].join('\n');
			await LineService.notifyClassroomGroups(student.classroomId, message);
		}

		return toBehaviorDto(created);
	}

	static async uploadPhoto(user: AuthUser | null, id: string, file: File) {
		const actor = requireUser(user);
		const existing = await prisma.behaviorRecord.findUnique({
			where: { id },
			select: { id: true, classroomId: true, recordedById: true, photoKey: true }
		});
		if (!existing) {
			throw new HttpError(404, 'ไม่พบบันทึกคะแนนความประพฤติ');
		}
		await assertCanEditRecord(actor, existing);

		const { bytes, mimeType } = await readImageUpload(file);
		const ext = MIME_TO_EXT[mimeType] ?? 'jpg';
		const nextKey = `behavior/${id}-${randomBytes(6).toString('hex')}.${ext}`;
		await putObject(nextKey, bytes, mimeType);

		const updated = await prisma.behaviorRecord.update({
			where: { id },
			data: { photoKey: nextKey, photoMimeType: mimeType },
			include: behaviorInclude
		});

		if (existing.photoKey) {
			await deleteObject(existing.photoKey);
		}

		return toBehaviorDto(updated);
	}

	static async getPhoto(user: AuthUser | null, id: string) {
		const signedInUser = requireSignedIn(user);
		const existing = await prisma.behaviorRecord.findUnique({
			where: { id },
			select: { studentId: true, photoKey: true, photoMimeType: true }
		});
		if (!existing || !existing.photoKey || !existing.photoMimeType) {
			throw new HttpError(404, 'ไม่พบรูปภาพประกอบรายการนี้');
		}
		if (signedInUser.role === 'STUDENT' && existing.studentId !== signedInUser.id) {
			throw new HttpError(403, 'ไม่มีสิทธิ์ดูรูปภาพนี้');
		}
		const bytes = await getObject(existing.photoKey);
		if (!bytes) {
			throw new HttpError(404, 'ไม่พบไฟล์รูปภาพในที่จัดเก็บ');
		}
		return { bytes, mimeType: existing.photoMimeType };
	}

	static async remove(user: AuthUser | null, id: string) {
		const actor = requireUser(user);
		const existing = await prisma.behaviorRecord.findUnique({
			where: { id },
			include: behaviorInclude
		});
		if (!existing) {
			throw new HttpError(404, 'ไม่พบบันทึกคะแนนความประพฤติ');
		}
		await assertCanEditRecord(actor, existing);

		const pointsText = existing.points > 0 ? `+${existing.points}` : `${existing.points}`;
		await prisma.$transaction(async (transaction) => {
			await transaction.behaviorRecord.delete({ where: { id } });
			await writeAuditLog(
				actor,
				{
					action: 'behavior.delete',
					summary: `ลบบันทึกความประพฤติ (${pointsText} คะแนน) ของ ${studentFullName(existing.student)} ห้อง ${existing.classroom.name}`,
					classroomId: existing.classroomId,
					details: { behaviorId: id, studentId: existing.studentId, points: existing.points }
				},
				transaction
			);
		});

		if (existing.photoKey) {
			await deleteObject(existing.photoKey);
		}

		return { ok: true };
	}
}
