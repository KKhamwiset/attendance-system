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
	classroomQuery: t.Object({ date: DateSchema }),
	classroomImageQuery: t.Object({
		date: DateSchema,
		v: t.String({ maxLength: 20 }),
		page: t.Numeric({ minimum: 1, maximum: 20 }),
		preview: t.Optional(t.Literal('1'))
	}),
	atRiskQuery: t.Object({
		from: t.Optional(DateSchema),
		to: t.Optional(DateSchema),
		grade: t.Optional(t.Numeric({ minimum: 1, maximum: 6 })),
		classroomId: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
		warnThreshold: t.Optional(t.Numeric({ minimum: 2, maximum: 99 })),
		riskThreshold: t.Optional(t.Numeric({ minimum: 1, maximum: 98 })),
		minSessions: t.Optional(t.Numeric({ minimum: 1, maximum: 100 }))
	})
};
