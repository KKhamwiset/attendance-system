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

	/**
	 * At-risk ("เสี่ยง มส.") report across non-homeroom subject periods (`period > 0`).
	 * Flags each subject where attendance rate `(present + late) / total * 100` falls below
	 * `riskThreshold` (default 80%) or `warnThreshold` (default 85%), plus overall student rate.
	 */
	static async getAtRiskReport(options: {
		from?: string;
		to?: string;
		grade?: number;
		classroomId?: string;
		/** Limits the report to these rooms (a homeroom teacher outside วิชาการ / ทั่วไป). */
		classroomIds?: string[];
		warnThreshold?: number;
		riskThreshold?: number;
		minSessions?: number;
	}) {
		const warnThreshold = options.warnThreshold ?? 85;
		const riskThreshold = options.riskThreshold ?? 80;
		const minSessions = options.minSessions ?? 1;
		if (warnThreshold <= riskThreshold) {
			throw new HttpError(400, 'เกณฑ์เฝ้าระวังต้องสูงกว่าเกณฑ์เสี่ยง มส.');
		}
		if ((options.from && !options.to) || (!options.from && options.to)) {
			throw new HttpError(400, 'กรุณาระบุทั้งวันที่เริ่มต้นและวันที่สิ้นสุด');
		}

		let fromKey = options.from ?? '';
		let toKey = options.to ?? '';
		let termName: string | null = null;

		if (fromKey && toKey) {
			const matchingTerm = await prisma.academicTerm.findFirst({
				where: { startDate: toDbDate(fromKey), endDate: toDbDate(toKey) },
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
			} else {
				const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
				const start = toDbDate(todayKey);
				start.setUTCDate(start.getUTCDate() - 89);
				fromKey = toDateKey(start);
				toKey = todayKey;
			}
		}

		const { from, to } = toDbDateRange(fromKey, toKey);
		const gradeFilter = options.grade ? Prisma.sql`AND c."grade" = ${options.grade}` : Prisma.empty;
		const classroomFilter = options.classroomId ? Prisma.sql`AND st."classroomId" = ${options.classroomId}` : Prisma.empty;
		const classroomsFilter = options.classroomIds ? Prisma.sql`AND st."classroomId" IN (${Prisma.join(options.classroomIds)})` : Prisma.empty;

		const [rows, subjects] = await Promise.all([
			prisma.$queryRaw<{ studentId: string; subjectCode: string; status: string; count: bigint }[]>`
				SELECT a."studentId", s."subjectCode", a."status", COUNT(*) AS "count"
				FROM "Attendance" a
				JOIN "AttendanceSession" s ON s."id" = a."sessionId"
				JOIN "Student" st ON st."id" = a."studentId"
				JOIN "Classroom" c ON c."id" = st."classroomId"
				WHERE s."date" BETWEEN ${from} AND ${to}
					AND s."period" > 0
					AND st."status" = 'ACTIVE'
					${gradeFilter}
					${classroomFilter}
					${classroomsFilter}
				GROUP BY 1, 2, 3
			`,
			prisma.subject.findMany({ select: { grade: true, code: true, name: true } })
		]);

		const subjectNameMap = new Map(subjects.map((subject) => [`${subject.grade}:${subject.code}`, subject.name]));

		type Counts = { present: number; late: number; absent: number; leave: number };
		const byStudent = new Map<string, Map<string, Counts>>();
		for (const row of rows) {
			let subjectMap = byStudent.get(row.studentId);
			if (!subjectMap) {
				subjectMap = new Map<string, Counts>();
				byStudent.set(row.studentId, subjectMap);
			}
			let counts = subjectMap.get(row.subjectCode);
			if (!counts) {
				counts = { present: 0, late: 0, absent: 0, leave: 0 };
				subjectMap.set(row.subjectCode, counts);
			}
			counts[toApiStatus(row.status as Parameters<typeof toApiStatus>[0])] += Number(row.count);
		}

		const checkedStudentIds = [...byStudent.keys()];
		if (checkedStudentIds.length === 0) {
			return {
				from: fromKey,
				to: toKey,
				termName,
				warnThreshold,
				riskThreshold,
				minSessions,
				summary: {
					totalStudentsChecked: 0,
					totalRiskStudents: 0,
					totalWarningStudents: 0,
					totalRiskSubjects: 0,
					totalWarningSubjects: 0
				},
				students: []
			};
		}

		const studentRows = await prisma.student.findMany({
			where: { id: { in: checkedStudentIds } },
			select: { ...studentSelect, classroom: { select: { id: true, name: true, grade: true, room: true } } }
		});
		const studentMap = new Map(studentRows.map((student) => [student.id, student]));

		type AtRiskSubject = {
			subjectCode: string;
			subjectName: string | null;
			level: 'risk' | 'warning';
			rate: number;
			attended: number;
			total: number;
			late: number;
			absent: number;
			leave: number;
		};

		type AtRiskStudentEntry = {
			student: ReturnType<typeof toStudentDto> & { classroom: { id: string; name: string; grade: number; room: string } };
			level: 'risk' | 'warning';
			overallRate: number;
			worstRate: number;
			totalSessions: number;
			attendedSessions: number;
			lateCount: number;
			absentCount: number;
			leaveCount: number;
			subjects: AtRiskSubject[];
		};

		const flaggedStudents: AtRiskStudentEntry[] = [];
		let totalRiskStudents = 0;
		let totalWarningStudents = 0;
		let totalRiskSubjects = 0;
		let totalWarningSubjects = 0;

		for (const [studentId, subjectMap] of byStudent) {
			const student = studentMap.get(studentId);
			if (!student) {
				continue;
			}
			let totalSessions = 0;
			let attendedSessions = 0;
			let lateCount = 0;
			let absentCount = 0;
			let leaveCount = 0;
			const flaggedSubjects: AtRiskSubject[] = [];

			for (const [subjectCode, counts] of subjectMap) {
				const total = counts.present + counts.late + counts.absent + counts.leave;
				const attended = counts.present + counts.late;
				totalSessions += total;
				attendedSessions += attended;
				lateCount += counts.late;
				absentCount += counts.absent;
				leaveCount += counts.leave;

				if (total < minSessions) {
					continue;
				}
				const exactRate = (attended / total) * 100;
				const displayRate = Math.round(exactRate * 10) / 10;
				if (exactRate < riskThreshold) {
					flaggedSubjects.push({
						subjectCode,
						subjectName: subjectNameMap.get(`${student.classroom.grade}:${subjectCode}`) ?? null,
						level: 'risk',
						rate: displayRate,
						attended,
						total,
						late: counts.late,
						absent: counts.absent,
						leave: counts.leave
					});
					totalRiskSubjects += 1;
				} else if (exactRate < warnThreshold) {
					flaggedSubjects.push({
						subjectCode,
						subjectName: subjectNameMap.get(`${student.classroom.grade}:${subjectCode}`) ?? null,
						level: 'warning',
						rate: displayRate,
						attended,
						total,
						late: counts.late,
						absent: counts.absent,
						leave: counts.leave
					});
					totalWarningSubjects += 1;
				}
			}

			if (totalSessions === 0) {
				continue;
			}
			const exactOverall = (attendedSessions / totalSessions) * 100;
			const overallRate = Math.round(exactOverall * 10) / 10;
			const overallFlagged = totalSessions >= minSessions && exactOverall < warnThreshold;
			if (flaggedSubjects.length === 0 && !overallFlagged) {
				continue;
			}

			flaggedSubjects.sort((first, second) => first.rate - second.rate || first.subjectCode.localeCompare(second.subjectCode, 'th'));
			const hasRisk = flaggedSubjects.some((subject) => subject.level === 'risk') || (totalSessions >= minSessions && exactOverall < riskThreshold);
			const level: 'risk' | 'warning' = hasRisk ? 'risk' : 'warning';
			if (level === 'risk') {
				totalRiskStudents += 1;
			} else {
				totalWarningStudents += 1;
			}

			const worstRate = flaggedSubjects.length > 0 ? Math.min(overallRate, flaggedSubjects[0]!.rate) : overallRate;
			const { classroom, ...studentFields } = student;
			flaggedStudents.push({
				student: { ...toStudentDto(studentFields), classroom },
				level,
				overallRate,
				worstRate,
				totalSessions,
				attendedSessions,
				lateCount,
				absentCount,
				leaveCount,
				subjects: flaggedSubjects
			});
		}

		flaggedStudents.sort((first, second) => {
			if (first.level !== second.level) {
				return first.level === 'risk' ? -1 : 1;
			}
			if (first.worstRate !== second.worstRate) {
				return first.worstRate - second.worstRate;
			}
			if (first.student.classroom.grade !== second.student.classroom.grade) {
				return first.student.classroom.grade - second.student.classroom.grade;
			}
			if (first.student.classroom.room !== second.student.classroom.room) {
				return first.student.classroom.room.localeCompare(second.student.classroom.room, 'th', { numeric: true });
			}
			return first.student.number - second.student.number;
		});

		return {
			from: fromKey,
			to: toKey,
			termName,
			warnThreshold,
			riskThreshold,
			minSessions,
			summary: {
				totalStudentsChecked: checkedStudentIds.length,
				totalRiskStudents,
				totalWarningStudents,
				totalRiskSubjects,
				totalWarningSubjects
			},
			students: flaggedStudents
		};
	}
}
