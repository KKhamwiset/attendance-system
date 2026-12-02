import { t } from 'elysia';
import { DateSchema } from '../../shared/schemas';

export const ReportModel = {
	searchQuery: t.Object({ q: t.String({ maxLength: 100 }) }),
	overviewQuery: t.Object({
		from: DateSchema,
		to: DateSchema,
		date: DateSchema,
		group: t.Optional(t.Union([t.Literal('day'), t.Literal('week')]))
	}),
	studentQuery: t.Object({ from: DateSchema, to: DateSchema }),
	classroomQuery: t.Object({ date: DateSchema })
};
