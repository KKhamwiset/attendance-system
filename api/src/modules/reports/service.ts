import { Prisma } from '../../generated/prisma/client';
import { prisma, toDateKey, toDbDate, toDbDateRange } from '../../shared/db';
import { sessionSelect, studentSelect, toApiStatus, toSessionDto, toStudentDto } from '../../shared/mappers';
import { pdfToPngs, renderPdf, toPdfResponse } from '../../shared/pdf';
import { HttpError } from '../../shared/errors';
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

/** The daily letter or the paper survey of a room for a day; the survey also prints the homeroom teachers. */
async function renderClassroomPdf(classroomId: string, dateKey: string, template: 'room-daily-letter' | 'room-teaching-survey') {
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
	return { pdf, classroomName: report.classroom.name };
}

// A4 at 150 DPI is 1240 × 1754 px, sharp enough to read names when zoomed; the preview stays far below LINE's 1 MB.
const REPORT_IMAGE_DPI = 150;
const REPORT_PREVIEW_DPI = 60;
// LINE fetches each picture (and its preview) itself, maybe more than once, so the pages of a send are kept a while.
// shortcut: in memory, so a restart renders them again on LINE's next fetch; move to object storage on several instances.
const REPORT_IMAGE_CACHE_MS = 60 * 60_000;
const REPORT_IMAGE_CACHE_SIZE = 60;
const reportImageCache = new Map<string, { expiresAt: number; pages: Promise<{ full: Buffer; preview: Buffer }[]> }>();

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
			prisma.student.findMany({ where: { classroomId: classroom.id, status: 'ACTIVE' }, select: studentSelect, orderBy: { number: 'asc' } }),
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

	static async getClassroomReportPdf(classroomId: string, dateKey: string, template: 'room-daily-letter' | 'room-teaching-survey') {
		const { pdf, classroomName } = await renderClassroomPdf(classroomId, dateKey, template);
		const title = template === 'room-teaching-survey' ? 'แบบสำรวจ' : 'รายงาน';
		return toPdfResponse(pdf, `${title}-${toFileSafe(classroomName)}-${dateKey}.pdf`);
	}

	/**
	 * The room's daily letter as PNG pages, for LINE image messages (LINE takes images by URL, not files).
	 * `version` comes from the bot: a new one per send, so LINE never shows an older picture of the same day.
	 */
	static getClassroomReportImages(classroomId: string, dateKey: string, version: string) {
		const key = `${classroomId}:${dateKey}:${version}`;
		const now = Date.now();
		for (const [cachedKey, entry] of reportImageCache) {
			if (entry.expiresAt <= now) {
				reportImageCache.delete(cachedKey);
			}
		}
		const cached = reportImageCache.get(key);
		if (cached) {
			return cached.pages;
		}
		const pages = renderClassroomPdf(classroomId, dateKey, 'room-daily-letter').then(({ pdf }) =>
			pdfToPngs(pdf, REPORT_IMAGE_DPI, REPORT_PREVIEW_DPI)
		);
		pages.catch(() => reportImageCache.delete(key)); // a failed render is not kept
		reportImageCache.set(key, { expiresAt: now + REPORT_IMAGE_CACHE_MS, pages });
		if (reportImageCache.size > REPORT_IMAGE_CACHE_SIZE) {
			reportImageCache.delete(reportImageCache.keys().next().value!);
		}
		return pages;
	}

	static async getClassroomReportImage(classroomId: string, dateKey: string, version: string, page: number, preview: boolean) {
		const pages = await ReportService.getClassroomReportImages(classroomId, dateKey, version);
		const image = pages[page - 1];
		if (!image) {
			throw new HttpError(404, 'ไม่พบหน้านี้ของรายงาน');
		}
		return new Response(preview ? image.preview : image.full, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } });
	}

	/** Status counts per student over a range, counted by Postgres: one row per (student, status), not one per period. */
	static async getClassroomSummaryPdf(classroomId: string, fromDate: string, toDate: string) {
		const { from, to } = toDbDateRange(fromDate, toDate);
		const classroom = await prisma.classroom.findUniqueOrThrow({ where: { id: classroomId }, select: { name: true } });
		const [students, groups, school] = await Promise.all([
			prisma.student.findMany({ where: { classroomId, status: 'ACTIVE' }, select: studentSelect, orderBy: { number: 'asc' } }),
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
