import { Elysia } from 'elysia';
import { auth, getClientIp, HttpError, requireUser } from '../../shared/auth';
import { canUseFeature } from '../../shared/departments';
import { prisma } from '../../shared/db';
import { ReportModel } from './model';
import { ReportService } from './service';
import { ClassroomService } from '../classrooms/service';

const MAX_PUBLIC_PDF_PER_MINUTE = 20;
const PDF_WINDOW_MS = 60_000;
const pdfHitsByIp = new Map<string, { count: number; expiresAt: number }>();

function assertPublicPdfRateAllowed(headers: Record<string, string | undefined>, fallbackIp?: string) {
	if (process.env.NODE_ENV === 'test') {
		return;
	}
	const ip = getClientIp(headers, fallbackIp);
	const now = Date.now();
	if (pdfHitsByIp.size > 5000) {
		for (const [key, entry] of pdfHitsByIp) {
			if (entry.expiresAt <= now) {
				pdfHitsByIp.delete(key);
			}
		}
	}
	const entry = pdfHitsByIp.get(ip);
	if (!entry || entry.expiresAt <= now) {
		pdfHitsByIp.set(ip, { count: 1, expiresAt: now + PDF_WINDOW_MS });
		return;
	}
	if (entry.count >= MAX_PUBLIC_PDF_PER_MINUTE) {
		throw new HttpError(429, 'ขอสร้างเอกสาร PDF บ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่');
	}
	entry.count += 1;
}

// Staff-only analytical reports (at-risk / มส. monitoring).
export const staffReportController = new Elysia({ prefix: '/reports' })
	.use(auth)
	.get(
		'/at-risk',
		async ({ user, query }) => {
			const signedInUser = requireUser(user);
			if (canUseFeature(signedInUser, 'atRiskSchoolWide')) {
				return ReportService.getAtRiskReport(query);
			}
			// other teachers: only the rooms they are homeroom teacher of
			const homeroomIds = (
				await prisma.classroom.findMany({ where: { homeroomTeachers: { some: { id: signedInUser.teacherId ?? '' } } }, select: { id: true } })
			).map((classroom) => classroom.id);
			if (!homeroomIds.length) {
				throw new HttpError(403, 'ดูนักเรียนเสี่ยง มส. ได้เฉพาะครูที่ปรึกษา (ห้องของตัวเอง) หรือครูฝ่ายบริหารงานวิชาการ / บริหารทั่วไป');
			}
			if (query.classroomId && !homeroomIds.includes(query.classroomId)) {
				throw new HttpError(403, 'ดูได้เฉพาะห้องที่เป็นครูที่ปรึกษา');
			}
			return ReportService.getAtRiskReport({ ...query, classroomIds: query.classroomId ? [query.classroomId] : homeroomIds });
		},
		{ query: ReportModel.atRiskQuery }
	);

// Public reports (no sign-in): search + overview + student / classroom attendance.
export const reportController = new Elysia({ prefix: '/public' })
	.get('/search', ({ query }) => ReportService.search(query.q), { query: ReportModel.searchQuery })
	.get('/overview', ({ query }) => ReportService.getOverview(query.from, query.to, query.date, query.group), { query: ReportModel.overviewQuery })
	.get('/students/:id', ({ params, query }) => ReportService.getStudentReport(params.id, query.from, query.to), {
		query: ReportModel.studentQuery
	})
	.get('/classrooms/:id', ({ params, query }) => ReportService.getClassroomReport(params.id, query.date), {
		query: ReportModel.classroomQuery
	})
	// the page links it with ?v=<timetableUpdatedAt>, so a new upload gets a new URL and the cache can be long
	.get(
		'/classrooms/:id/timetable',
		async ({ params }) =>
			new Response(await ClassroomService.getTimetable(params.id), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } })
	)
	// PDFs, opened inline in the browser (rate-limited per IP to guard WeasyPrint CPU)
	.get(
		'/students/:id/pdf',
		({ params, query, headers, server, request }) => {
			assertPublicPdfRateAllowed(headers, server?.requestIP(request)?.address);
			return ReportService.getStudentReportPdf(params.id, query.from, query.to);
		},
		{ query: ReportModel.studentQuery }
	)
	.get(
		'/classrooms/:id/pdf',
		({ params, query, headers, server, request }) => {
			assertPublicPdfRateAllowed(headers, server?.requestIP(request)?.address);
			return ReportService.getClassroomReportPdf(params.id, query.date, 'room-daily-letter');
		},
		{ query: ReportModel.classroomQuery }
	)
	// one page of the daily letter as a picture, for the LINE bot (LINE fetches images by URL); ?v= is set per send
	.get(
		'/classrooms/:id/report-image',
		({ params, query }) => ReportService.getClassroomReportImage(params.id, query.date, query.v, query.page, query.preview === '1'),
		{ query: ReportModel.classroomImageQuery }
	)
	.get(
		'/classrooms/:id/survey',
		({ params, query, headers, server, request }) => {
			assertPublicPdfRateAllowed(headers, server?.requestIP(request)?.address);
			return ReportService.getClassroomReportPdf(params.id, query.date, 'room-teaching-survey');
		},
		{ query: ReportModel.classroomQuery }
	)
	.get(
		'/classrooms/:id/summary',
		({ params, query, headers, server, request }) => {
			assertPublicPdfRateAllowed(headers, server?.requestIP(request)?.address);
			return ReportService.getClassroomSummaryPdf(params.id, query.from, query.to);
		},
		{ query: ReportModel.studentQuery }
	);
