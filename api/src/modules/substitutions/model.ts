import { t } from 'elysia';
import { DateSchema } from '../../shared/schemas';

const id = t.String({ minLength: 1, maxLength: 64 });

export const SubstitutionModel = {
	dateQuery: t.Object({ date: DateSchema }),
	candidatesQuery: t.Object({
		date: DateSchema,
		period: t.Numeric({ minimum: 0, maximum: 20 }),
		subject: t.Optional(t.String({ maxLength: 120 }))
	}),
	assignBody: t.Object({
		date: DateSchema,
		period: t.Integer({ minimum: 0, maximum: 20 }),
		classroomId: id,
		subject: t.String({ minLength: 1, maxLength: 120 }),
		absentTeacherId: t.Optional(t.Nullable(id)),
		substituteTeacherId: id
	})
};
