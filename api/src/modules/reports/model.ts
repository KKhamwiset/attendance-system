import { t } from 'elysia';
import { DateSchema } from '../../shared/schemas';

export const ReportModel = {
	searchQuery: t.Object({ q: t.String({ maxLength: 100 }) }),
	overviewQuery: t.Object({ from: DateSchema, to: DateSchema, date: DateSchema }),
	studentQuery: t.Object({ from: DateSchema, to: DateSchema }),
	classroomQuery: t.Object({ date: DateSchema })
};
