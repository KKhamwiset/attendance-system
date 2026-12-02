import { Prisma } from '../../generated/prisma/client';
import { prisma, toDateKey, toDbDate, toDbDateRange } from '../../shared/db';
import { sessionInclude, studentSelect, toApiStatus, toSessionDto, toStudentDto } from '../../shared/mappers';

export abstract class ReportService {
	static async search(rawQuery: string) {
		const searchText = rawQuery.trim();
		if (!searchText) {
			return { students: [], classrooms: [] };
		}
		// Every word must match the student's first name, last name, or code ("สมชาย ใจดี" matches both names).
		const words = searchText.split(/\s+/).slice(0, 4);
		const roomSearch = searchText.replace(/\s+/g, '').replace(/^ม\.?/, '');
		const [students, classrooms] = await Promise.all([
			prisma.student.findMany({
				where: {
					AND: words.map((word) => ({
						OR: [
							{ firstName: { contains: word, mode: 'insensitive' as const } },
							{ lastName: { contains: word, mode: 'insensitive' as const } },
							{ code: { contains: word, mode: 'insensitive' as const } }
						]
					}))
				},
				select: { ...studentSelect, classroom: { select: { name: true } } },
				orderBy: [{ classroomId: 'asc' }, { number: 'asc' }],
				take: 30
			}),
			prisma.classroom.findMany({ where: { name: { contains: roomSearch } }, orderBy: { name: 'asc' }, take: 20 })
		]);
		return {
			students: students.map(({ classroom, ...student }) => ({ ...toStudentDto(student), classroomName: classroom.name })),
			classrooms: classrooms.map((classroom) => ({ id: classroom.id, name: classroom.name, room: classroom.room }))
		};
	}

	// Whole-school picture for the home page: status counts per room per day over a range (the browser rolls them up
	// by room / grade / school), plus which room-periods were checked on `date`.
	// group 'week' buckets each count under its week's Monday, so a year comes back as ~52 points per room, not ~250.
	static async getOverview(fromDate: string, toDate: string, dateKey: string, group: 'day' | 'week' = 'day') {
		const { from, to } = toDbDateRange(fromDate, toDate);
		const bucket = group === 'week' ? Prisma.sql`date_trunc('week', s."date")::date` : Prisma.sql`s."date"`;
		const [statusRows, sessionRows, checkedOnDate] = await Promise.all([
			prisma.$queryRaw<{ classroomId: string; date: Date; status: string; count: bigint }[]>`
				SELECT s."classroomId", ${bucket} AS "date", a."status", COUNT(*) AS "count"
				FROM "Attendance" a JOIN "AttendanceSession" s ON s."id" = a."sessionId"
				WHERE s."date" BETWEEN ${from} AND ${to}
				GROUP BY 1, 2, 3`,
			prisma.$queryRaw<{ classroomId: string; date: Date; count: bigint }[]>`
				SELECT s."classroomId", ${bucket} AS "date", COUNT(*) AS "count" FROM "AttendanceSession" s
				WHERE s."date" BETWEEN ${from} AND ${to}
				GROUP BY 1, 2`,
			prisma.attendanceSession.findMany({
				where: { date: toDbDate(dateKey) },
				select: { classroomId: true, period: true, subjectCode: true, recordedBy: { select: { name: true } } }
			})
		]);
		return {
			statusCounts: statusRows.map((row) => ({
				classroomId: row.classroomId,
				date: toDateKey(row.date),
				status: toApiStatus(row.status as Parameters<typeof toApiStatus>[0]),
				count: Number(row.count)
			})),
			checkedPeriodCounts: sessionRows.map((row) => ({ classroomId: row.classroomId, date: toDateKey(row.date), count: Number(row.count) })),
			checkedOnDate: checkedOnDate.map((session) => ({
				classroomId: session.classroomId,
				period: session.period,
				subjectCode: session.subjectCode,
				recordedBy: session.recordedBy?.name ?? null
			}))
		};
	}

	static async getStudentReport(studentId: string, fromDate: string, toDate: string) {
		const { from, to } = toDbDateRange(fromDate, toDate);
		const student = await prisma.student.findUniqueOrThrow({
			where: { id: studentId },
			select: { ...studentSelect, classroom: { select: { id: true, name: true, room: true } } }
		});
		const attendance = await prisma.attendance.findMany({
			where: { studentId: student.id, session: { date: { gte: from, lte: to } } },
			include: { session: { select: { date: true, period: true, subjectCode: true } } },
			orderBy: [{ session: { date: 'desc' } }, { session: { period: 'asc' } }]
		});
		const { classroom, ...studentFields } = student;
		return {
			student: { ...toStudentDto(studentFields), classroom },
			records: attendance.map((record) => ({
				date: toDateKey(record.session.date),
				period: record.session.period,
				subjectCode: record.session.subjectCode,
				status: toApiStatus(record.status)
			}))
		};
	}

	static async getClassroomReport(classroomId: string, dateKey: string) {
		const date = toDbDate(dateKey);
		const classroom = await prisma.classroom.findUniqueOrThrow({ where: { id: classroomId } });
		const [students, sessions] = await Promise.all([
			prisma.student.findMany({ where: { classroomId: classroom.id }, select: studentSelect, orderBy: { number: 'asc' } }),
			prisma.attendanceSession.findMany({
				where: { classroomId: classroom.id, date },
				include: sessionInclude,
				orderBy: { period: 'asc' }
			})
		]);
		return {
			classroom: { id: classroom.id, name: classroom.name, room: classroom.room, grade: classroom.grade },
			students: students.map(toStudentDto),
			sessions: sessions.map(toSessionDto)
		};
	}
}
