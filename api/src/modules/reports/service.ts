import { Prisma } from '../../generated/prisma/client';
import { prisma, toDateKey, toDbDate, toDbDateRange } from '../../shared/db';
import { sessionSelect, studentSelect, toApiStatus, toSessionDto, toStudentDto } from '../../shared/mappers';
import { renderPdf, toPdfResponse } from '../../shared/pdf';
import { SchoolService } from '../school/service';

/** Name + logo as a data: URI (render.py only loads data: URIs). */
async function getSchoolForPdf() {
	const info = await SchoolService.getInfo();
	if (!info.hasLogo) {
		return { name: info.name, logo: null };
	}
	const { bytes, mimeType } = await SchoolService.getImage('logo');
	return { name: info.name, logo: `data:${mimeType};base64,${Buffer.from(bytes).toString('base64')}` };
}

/** { code: name } for one grade: the reports print the subject name next to each code. */
async function getSubjectNames(grade: number) {
	const subjects = await prisma.subject.findMany({ where: { grade }, select: { code: true, name: true } });
	return Object.fromEntries(subjects.map((subject) => [subject.code, subject.name]));
}

/** "ม.1/1" can't go in a file name as is. */
const toFileSafe = (classroomName: string) => classroomName.replaceAll('/', '-');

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
			select: { ...studentSelect, classroom: { select: { id: true, name: true, room: true, grade: true } } }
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
				select: sessionSelect,
				orderBy: { period: 'asc' }
			})
		]);
		return {
			classroom: {
				id: classroom.id,
				name: classroom.name,
				room: classroom.room,
				grade: classroom.grade,
				timetableUpdatedAt: classroom.timetableUpdatedAt?.toISOString() ?? null
			},
			students: students.map(toStudentDto),
			sessions: sessions.map((session) => toSessionDto(session, false))
		};
	}

	// The PDFs fetch their data first, so a missing student/room or a bad date fails (404/400) before Python runs.

	static async getStudentReportPdf(studentId: string, fromDate: string, toDate: string) {
		const [report, school] = await Promise.all([ReportService.getStudentReport(studentId, fromDate, toDate), getSchoolForPdf()]);
		const subjects = await getSubjectNames(report.student.classroom.grade);
		const pdf = await renderPdf('student-attendance-letter', { school, subjects, fromDate, toDate, ...report });
		return toPdfResponse(pdf, `รายงาน-${report.student.firstName}-${report.student.lastName}-${fromDate}-${toDate}.pdf`);
	}

	/** The daily letter and the paper survey take the same data; the survey also prints the homeroom teachers. */
	static async getClassroomReportPdf(classroomId: string, dateKey: string, template: 'room-daily-letter' | 'room-teaching-survey') {
		const [report, school, homeroom] = await Promise.all([
			ReportService.getClassroomReport(classroomId, dateKey),
			getSchoolForPdf(),
			prisma.classroom.findUnique({
				where: { id: classroomId },
				select: { homeroomTeachers: { select: { name: true }, orderBy: { name: 'asc' } } }
			})
		]);
		const subjects = await getSubjectNames(report.classroom.grade);
		const homeroomTeachers = homeroom?.homeroomTeachers.map((teacher) => teacher.name) ?? [];
		const pdf = await renderPdf(template, { school, subjects, date: dateKey, ...report, classroom: { ...report.classroom, homeroomTeachers } });
		const title = template === 'room-teaching-survey' ? 'แบบสำรวจ' : 'รายงาน';
		return toPdfResponse(pdf, `${title}-${toFileSafe(report.classroom.name)}-${dateKey}.pdf`);
	}

	/** Status counts per student over a range, counted by Postgres: one row per (student, status), not one per period. */
	static async getClassroomSummaryPdf(classroomId: string, fromDate: string, toDate: string) {
		const { from, to } = toDbDateRange(fromDate, toDate);
		const classroom = await prisma.classroom.findUniqueOrThrow({ where: { id: classroomId }, select: { name: true } });
		const [students, groups, school] = await Promise.all([
			prisma.student.findMany({ where: { classroomId }, select: studentSelect, orderBy: { number: 'asc' } }),
			prisma.attendance.groupBy({
				by: ['studentId', 'status'],
				where: { session: { classroomId, date: { gte: from, lte: to } } },
				_count: { _all: true }
			}),
			getSchoolForPdf()
		]);
		const countsByStudent = new Map(students.map((student) => [student.id, { present: 0, late: 0, absent: 0, leave: 0 }]));
		for (const group of groups) {
			// a student who has since moved to another room isn't on this list
			const counts = countsByStudent.get(group.studentId);
			if (counts) {
				counts[toApiStatus(group.status)] += group._count._all;
			}
		}
		const pdf = await renderPdf('room-summary-letter', {
			school,
			fromDate,
			toDate,
			classroom,
			students: students.map((student) => ({ ...toStudentDto(student), counts: countsByStudent.get(student.id) }))
		});
		return toPdfResponse(pdf, `สรุป-${toFileSafe(classroom.name)}-${fromDate}-${toDate}.pdf`);
	}
}
