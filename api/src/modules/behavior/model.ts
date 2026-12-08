import { t } from 'elysia';
import { DateSchema } from '../../shared/schemas';

export const BehaviorModel = {
	listQuery: t.Object({
		classroomId: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
		studentId: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
		from: t.Optional(DateSchema),
		to: t.Optional(DateSchema)
	}),
	createBody: t.Object({
		studentId: t.String({ minLength: 1, maxLength: 64 }),
		date: DateSchema,
		points: t.Integer({ minimum: -100, maximum: 100 }),
		category: t.String({ minLength: 1, maxLength: 60 }),
		reason: t.String({ minLength: 1, maxLength: 500 }),
		notifyLine: t.Optional(t.Boolean())
	}),
	photoBody: t.Object({
		file: t.File({ maxSize: '2m' })
	})
};
