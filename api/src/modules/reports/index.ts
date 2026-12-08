import { Elysia } from 'elysia';
import { auth, requireUser } from '../../shared/auth';
import { ReportModel } from './model';
import { ReportService } from './service';
import { ClassroomService } from '../classrooms/service';

// Staff-only analytical reports (at-risk / มส. monitoring).
export const staffReportController = new Elysia({ prefix: '/reports' })
	.use(auth)
	.get(
		'/at-risk',
		({ user, query }) => {
			requireUser(user);
			return ReportService.getAtRiskReport(query);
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
	// PDFs, opened inline in the browser
	.get('/students/:id/pdf', ({ params, query }) => ReportService.getStudentReportPdf(params.id, query.from, query.to), {
		query: ReportModel.studentQuery
	})
	.get('/classrooms/:id/pdf', ({ params, query }) => ReportService.getClassroomReportPdf(params.id, query.date, 'room-daily-letter'), {
		query: ReportModel.classroomQuery
	})
	// one page of the daily letter as a picture, for the LINE bot (LINE fetches images by URL); ?v= is set per send
	.get(
		'/classrooms/:id/report-image',
		({ params, query }) => ReportService.getClassroomReportImage(params.id, query.date, query.v, query.page, query.preview === '1'),
		{ query: ReportModel.classroomImageQuery }
	)
	.get('/classrooms/:id/survey', ({ params, query }) => ReportService.getClassroomReportPdf(params.id, query.date, 'room-teaching-survey'), {
		query: ReportModel.classroomQuery
	})
	.get('/classrooms/:id/summary', ({ params, query }) => ReportService.getClassroomSummaryPdf(params.id, query.from, query.to), {
		query: ReportModel.studentQuery
	});
