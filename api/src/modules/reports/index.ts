import { Elysia } from 'elysia';
import { ReportModel } from './model';
import { ReportService } from './service';
import { ClassroomService } from '../classrooms/service';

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
	.get('/classrooms/:id/survey', ({ params, query }) => ReportService.getClassroomReportPdf(params.id, query.date, 'room-teaching-survey'), {
		query: ReportModel.classroomQuery
	})
	.get('/classrooms/:id/summary', ({ params, query }) => ReportService.getClassroomSummaryPdf(params.id, query.from, query.to), {
		query: ReportModel.studentQuery
	});
