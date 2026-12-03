import { Prisma, type AttendanceStatus } from '../../generated/prisma/client';
import { prisma, toDateKey, toDbDate } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import { formatPeriodLabel, formatThaiDate, HOMEROOM_PERIOD, HOMEROOM_SUBJECT_CODE, studentFullName } from '../../shared/format';
import { readImageUpload } from '../../shared/images';
import { sessionSelect, toApiStatus, toDbStatus, toSessionDto } from '../../shared/mappers';
import { deleteObject, getObject, putObject } from '../../shared/object-storage';
import { normalizeSubjectCode } from '../../shared/schemas';
import type { SaveAttendanceInput } from './model';

const PHOTO_EXT_BY_MIME: Record<string, string> = {
	'image/webp': 'webp',
	'image/jpeg': 'jpg',
	'image/png': 'png'
};

const STATUS_WORDS: Record<AttendanceStatus, string> = { PRESENT: 'มา', LATE: 'สาย', ABSENT: 'ขาด', LEAVE: 'ลา' };

type RoomStudent = { id: string; number: number; prefix: string; firstName: string; lastName: string };

export abstract class AttendanceService {
	static async listByDate(dateKey: string, classroomId?: string) {
		const sessions = await prisma.attendanceSession.findMany({
			where: { date: toDbDate(dateKey), ...(classroomId ? { classroomId } : {}) },
			select: sessionSelect,
			orderBy: { period: 'asc' }
		});
		return sessions.map((session) => toSessionDto(session));
	}

	static async getPhoto(sessionId: string) {
		const session = await prisma.attendanceSession.findUnique({
			where: { id: sessionId },
			select: { photoKey: true, photoMimeType: true }
		});
		if (!session?.photoKey || !session.photoMimeType) {
			throw new HttpError(404, 'ไม่พบรูปประกอบการเช็คชื่อ');
		}
		const bytes = await getObject(session.photoKey);
		if (!bytes) {
			throw new HttpError(404, 'ไม่พบรูปประกอบการเช็คชื่อ');
		}
		return { bytes, mimeType: session.photoMimeType };
	}

	static async uploadPhoto(teacher: AuditActor & { teacherId: string }, sessionId: string, file: File) {
		const { bytes, mimeType } = await readImageUpload(file);
		const existing = await prisma.attendanceSession.findUnique({
			where: { id: sessionId },
			select: {
				id: true,
				classroomId: true,
				date: true,
				period: true,
				subjectCode: true,
				photoKey: true,
				classroom: { select: { name: true } }
			}
		});
		if (!existing) {
			throw new HttpError(404, 'ไม่พบรายการเช็คชื่อนี้');
		}

		const extension = PHOTO_EXT_BY_MIME[mimeType] ?? 'webp';
		const nextPhotoKey = `attendance/${sessionId}-${crypto.randomUUID().slice(0, 8)}.${extension}`;
		await putObject(nextPhotoKey, bytes, mimeType);

		const updated = await prisma.$transaction(async (transaction) => {
			const saved = await transaction.attendanceSession.update({
				where: { id: sessionId },
				data: { photoKey: nextPhotoKey, photoMimeType: mimeType },
				select: sessionSelect
			});
			const where = `${existing.classroom.name} ${formatPeriodLabel(existing.period)} วันที่ ${formatThaiDate(existing.date)}`;
			const verb = existing.photoKey ? 'เปลี่ยนรูปประกอบการเช็คชื่อ' : 'แนบรูปประกอบการเช็คชื่อ';
			await writeAuditLog(
				teacher,
				{
					action: 'attendance.update',
					summary: `${verb} ${where}`,
					classroomId: existing.classroomId,
					details: { date: toDateKey(existing.date), period: existing.period, subjectCode: existing.subjectCode, changes: [] }
				},
				transaction
			);
			return saved;
		});

		if (existing.photoKey && existing.photoKey !== nextPhotoKey) {
			await deleteObject(existing.photoKey);
		}
		return toSessionDto(updated);
	}

	static async removePhoto(actor: AuditActor, sessionId: string) {
		const existing = await prisma.attendanceSession.findUnique({
			where: { id: sessionId },
			select: {
				id: true,
				classroomId: true,
				date: true,
				period: true,
				subjectCode: true,
				photoKey: true,
				classroom: { select: { name: true } }
			}
		});
		if (!existing) {
			throw new HttpError(404, 'ไม่พบรายการเช็คชื่อนี้');
		}

		const updated = await prisma.$transaction(async (transaction) => {
			const saved = await transaction.attendanceSession.update({
				where: { id: sessionId },
				data: { photoKey: null, photoMimeType: null },
				select: sessionSelect
			});
			if (existing.photoKey) {
				const where = `${existing.classroom.name} ${formatPeriodLabel(existing.period)} วันที่ ${formatThaiDate(existing.date)}`;
				await writeAuditLog(
					actor,
					{
						action: 'attendance.update',
						summary: `ลบรูปประกอบการเช็คชื่อ ${where}`,
						classroomId: existing.classroomId,
						details: { date: toDateKey(existing.date), period: existing.period, subjectCode: existing.subjectCode, changes: [] }
					},
					transaction
				);
			}
			return saved;
		});

		if (existing.photoKey) {
			await deleteObject(existing.photoKey);
		}
		return toSessionDto(updated);
	}

	static async saveSession(teacher: AuditActor & { teacherId: string }, body: SaveAttendanceInput) {
		const date = toDbDate(body.date);
		const weekday = date.getUTCDay();
		if (weekday === 0 || weekday === 6) {
			throw new HttpError(400, 'วันที่เลือกไม่ใช่วันเรียน');
		}
		const isHomeroom = body.period === HOMEROOM_PERIOD;
		const normalizedSubjectCode = normalizeSubjectCode(body.subjectCode);
		const subjectCode = isHomeroom ? normalizedSubjectCode || HOMEROOM_SUBJECT_CODE : normalizedSubjectCode;
		if (!subjectCode) {
			throw new HttpError(400, 'กรุณากรอกรหัสวิชา');
		}
		if (!(await prisma.period.count({ where: { number: body.period } }))) {
			throw new HttpError(400, `ไม่มี${formatPeriodLabel(body.period)}ในตารางเวลา`);
		}
		const classroom = await prisma.classroom.findUnique({ where: { id: body.classroomId }, select: { id: true, name: true } });
		if (!classroom) {
			throw new HttpError(404, 'ไม่พบห้องเรียนนี้ อาจถูกลบไปแล้ว — ลองรีเฟรชหน้า');
		}

		const studentIds = Object.keys(body.records);
		const students = await prisma.student.findMany({
			where: { id: { in: studentIds }, classroomId: classroom.id },
			select: { id: true, number: true, prefix: true, firstName: true, lastName: true },
			orderBy: { number: 'asc' }
		});
		if (students.length !== studentIds.length) {
			throw new HttpError(400, 'มีนักเรียนที่ไม่อยู่ในห้องนี้ — ลองรีเฟรชหน้า');
		}

		const save = () => AttendanceService.writeSession(teacher, classroom, students, body, date, subjectCode);
		try {
			return await save();
		} catch (error) {
			// Two teachers saving the same room-period for the first time at once: one insert loses the unique race.
			// Run again; the session now exists, so this save becomes an ordinary update.
			if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
				return await save();
			}
			throw error;
		}
	}

	private static async writeSession(
		teacher: AuditActor & { teacherId: string },
		classroom: { id: string; name: string },
		students: RoomStudent[],
		body: SaveAttendanceInput,
		date: Date,
		subjectCode: string
	) {
		const newStatusById = new Map(Object.entries(body.records).map(([studentId, status]) => [studentId, toDbStatus(status)]));
		const savedSession = await prisma.$transaction(async (transaction) => {
			// Lock the session row (if any) so a parallel save of the same class waits, and the "before" values below
			// are exactly what this save replaces.
			const [existing] = await transaction.$queryRaw<{ id: string; subjectCode: string }[]>`
				SELECT "id", "subjectCode" FROM "AttendanceSession"
				WHERE "classroomId" = ${classroom.id} AND "date" = ${body.date}::date AND "period" = ${body.period}
				FOR UPDATE`;

			const previousStatusById = new Map<string, AttendanceStatus>();
			let sessionId: string;
			if (existing) {
				sessionId = existing.id;
				const previousRecords = await transaction.attendance.findMany({
					where: { sessionId, studentId: { in: [...newStatusById.keys()] } },
					select: { studentId: true, status: true }
				});
				for (const record of previousRecords) previousStatusById.set(record.studentId, record.status);
				await transaction.attendanceSession.update({ where: { id: sessionId }, data: { subjectCode, recordedById: teacher.teacherId } });
			} else {
				const created = await transaction.attendanceSession.create({
					data: { classroomId: classroom.id, date, period: body.period, subjectCode, recordedById: teacher.teacherId }
				});
				sessionId = created.id;
			}

			// Replace the posted rows in two queries instead of one upsert per student.
			await transaction.attendance.deleteMany({ where: { sessionId, studentId: { in: [...newStatusById.keys()] } } });
			await transaction.attendance.createMany({
				data: [...newStatusById].map(([studentId, status]) => ({ sessionId, studentId, status }))
			});

			const periodLabel = formatPeriodLabel(body.period);
			const where = `${classroom.name} ${periodLabel} วันที่ ${formatThaiDate(date)}`;
			const subjectSummary = body.period === HOMEROOM_PERIOD ? '' : ` วิชา ${subjectCode}`;
			if (!existing) {
				const counts = { PRESENT: 0, LATE: 0, ABSENT: 0, LEAVE: 0 } as Record<AttendanceStatus, number>;
				for (const status of newStatusById.values()) {
					counts[status]++;
				}
				const countText = (Object.keys(counts) as AttendanceStatus[]).map((status) => `${STATUS_WORDS[status]} ${counts[status]}`).join(' · ');
				await writeAuditLog(
					teacher,
					{
						action: 'attendance.create',
						summary: `เช็คชื่อ ${where}${subjectSummary} — ${countText}`,
						classroomId: classroom.id,
						details: {
							date: body.date,
							period: body.period,
							subjectCode,
							counts: Object.fromEntries(Object.entries(counts).map(([status, count]) => [toApiStatus(status as AttendanceStatus), count])),
							// Present is the default; only the exceptions are worth keeping per student.
							notPresent: students
								.filter((student) => newStatusById.get(student.id) !== 'PRESENT')
								.map((student) => ({ studentId: student.id, name: studentFullName(student), status: toApiStatus(newStatusById.get(student.id)!) }))
						}
					},
					transaction
				);
			} else {
				const changes = students
					.filter((student) => previousStatusById.get(student.id) !== newStatusById.get(student.id))
					.map((student) => {
						const previousStatus = previousStatusById.get(student.id);
						return {
							studentId: student.id,
							name: studentFullName(student),
							from: previousStatus ? toApiStatus(previousStatus) : null,
							to: toApiStatus(newStatusById.get(student.id)!)
						};
					});
				const isSubjectChanged = existing.subjectCode !== subjectCode;
				if (changes.length || isSubjectChanged) {
					const parts = [
						...(changes.length ? [`เปลี่ยนสถานะ ${changes.length} คน`] : []),
						...(isSubjectChanged ? [`รหัสวิชา ${existing.subjectCode} → ${subjectCode}`] : [])
					];
					await writeAuditLog(
						teacher,
						{
							action: 'attendance.update',
							summary: `แก้การเช็คชื่อ ${where} — ${parts.join(' · ')}`,
							classroomId: classroom.id,
							details: { date: body.date, period: body.period, subjectCode, previousSubjectCode: existing.subjectCode, changes }
						},
						transaction
					);
				}
			}

			return transaction.attendanceSession.findUniqueOrThrow({ where: { id: sessionId }, select: sessionSelect });
		});
		return toSessionDto(savedSession);
	}
}
