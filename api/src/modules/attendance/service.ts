import { prisma, toDbDate } from '../../shared/db';
import { HttpError } from '../../shared/auth';
import { sessionInclude, toDbStatus, toSessionDto } from '../../shared/mappers';
import { normalizeSubjectCode } from '../../shared/schemas';
import type { SaveAttendanceInput } from './model';

export abstract class AttendanceService {
	static async listByDate(dateKey: string) {
		const sessions = await prisma.attendanceSession.findMany({
			where: { date: toDbDate(dateKey) },
			include: sessionInclude
		});
		return sessions.map(toSessionDto);
	}

	static async saveSession(teacherId: string, body: SaveAttendanceInput) {
		const date = toDbDate(body.date);
		const weekday = date.getUTCDay();
		if (weekday === 0 || weekday === 6) throw new HttpError(400, 'วันที่เลือกไม่ใช่วันเรียน');
		const subjectCode = normalizeSubjectCode(body.subjectCode);
		if (!subjectCode) throw new HttpError(400, 'กรุณากรอกรหัสวิชา');
		if (!(await prisma.period.count({ where: { number: body.period } }))) throw new HttpError(400, `ไม่มีคาบ ${body.period} ในตารางเวลา`);

		const studentIds = Object.keys(body.records);
		const studentsInRoom = await prisma.student.count({ where: { id: { in: studentIds }, classroomId: body.classroomId } });
		if (studentsInRoom !== studentIds.length) throw new HttpError(400, 'มีนักเรียนที่ไม่อยู่ในห้องนี้');

		const sessionKey = { classroomId_date_period: { classroomId: body.classroomId, date, period: body.period } };
		const savedSession = await prisma.$transaction(async (transaction) => {
			const session = await transaction.attendanceSession.upsert({
				where: sessionKey,
				create: { classroomId: body.classroomId, date, period: body.period, subjectCode, recordedById: teacherId },
				update: { subjectCode, recordedById: teacherId }
			});
			// Replace the posted rows in two queries instead of one upsert per student; the session upsert above
			// row-locks the session, so a parallel save of the same class waits for this transaction.
			await transaction.attendance.deleteMany({ where: { sessionId: session.id, studentId: { in: studentIds } } });
			await transaction.attendance.createMany({
				data: Object.entries(body.records).map(([studentId, status]) => ({ sessionId: session.id, studentId, status: toDbStatus(status) }))
			});
			return transaction.attendanceSession.findUniqueOrThrow({
				where: { id: session.id },
				include: sessionInclude
			});
		});
		return toSessionDto(savedSession);
	}
}
