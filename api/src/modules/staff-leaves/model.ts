import { t } from 'elysia';
import { DateSchema } from '../../shared/schemas';

const StaffLeaveTypeSchema = t.Union([t.Literal('SICK'), t.Literal('PERSONAL'), t.Literal('OFFICIAL'), t.Literal('OTHER')]);

export const StaffLeaveModel = {
	listQuery: t.Object({
		status: t.Optional(t.Union([t.Literal('PENDING'), t.Literal('APPROVED'), t.Literal('REJECTED')])),
		date: t.Optional(DateSchema)
	}),
	createBody: t.Object({
		teacherId: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
		type: StaffLeaveTypeSchema,
		startDate: DateSchema,
		endDate: DateSchema,
		reason: t.String({ minLength: 1, maxLength: 500 })
	}),
	reviewBody: t.Object({
		status: t.Union([t.Literal('APPROVED'), t.Literal('REJECTED')]),
		reviewNote: t.Optional(t.Nullable(t.String({ maxLength: 300 })))
	})
};
