import { Elysia } from 'elysia';
import { ReportModel } from './model';
import { ReportService } from './service';

// Public reports (no sign-in): search + overview + student / classroom attendance.
export const reportController = new Elysia({ prefix: '/public' })
	.get('/search', ({ query }) => ReportService.search(query.q), { query: ReportModel.searchQuery })
	.get('/overview', ({ query }) => ReportService.getOverview(query.from, query.to, query.date, query.group), { query: ReportModel.overviewQuery })
	.get('/students/:id', ({ params, query }) => ReportService.getStudentReport(params.id, query.from, query.to), {
		query: ReportModel.studentQuery
	})
	.get('/classrooms/:id', ({ params, query }) => ReportService.getClassroomReport(params.id, query.date), {
		query: ReportModel.classroomQuery
	});
