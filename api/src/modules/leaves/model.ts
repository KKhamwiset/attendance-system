import { t } from 'elysia';
import { DateSchema } from '../../shared/schemas';

const LeaveTypeSchema = t.Union([t.Literal('SICK'), t.Literal('PERSONAL'), t.Literal('OTHER')]);
const LeaveStatusSchema = t.Union([t.Literal('PENDING'), t.Literal('APPROVED'), t.Literal('REJECTED')]);

export const LeaveModel = {
	listQuery: t.Object({
		classroomId: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
		status: t.Optional(LeaveStatusSchema),
		date: t.Optional(DateSchema)
	}),
	createBody: t.Object({
		studentId: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
		type: LeaveTypeSchema,
		startDate: DateSchema,
		endDate: DateSchema,
		reason: t.String({ minLength: 1, maxLength: 500 }),
		autoApprove: t.Optional(t.Boolean())
	}),
	reviewBody: t.Object({
		status: t.Union([t.Literal('APPROVED'), t.Literal('REJECTED')]),
		reviewNote: t.Optional(t.Nullable(t.String({ maxLength: 300 })))
	}),
	attachmentBody: t.Object({
		file: t.File({ maxSize: '2m' })
	})
};
