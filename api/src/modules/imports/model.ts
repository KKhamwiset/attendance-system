import { t } from 'elysia';
import { TimeSchema } from '../../shared/schemas';

export const ImportModel = {
	periodsBody: t.Object({
		rows: t.Array(
			t.Object({
				line: t.Optional(t.Integer()),
				number: t.Integer({ minimum: 1, maximum: 20 }),
				start: TimeSchema,
				end: TimeSchema
			}),
			{ minItems: 1, maxItems: 20 }
		)
	}),
	studentsBody: t.Object({
		rows: t.Array(
			t.Object({
				line: t.Optional(t.Integer()),
				classroomId: t.String(),
				number: t.Integer({ minimum: 1 }),
				code: t.String({ minLength: 1, maxLength: 30 }),
				prefix: t.String({ maxLength: 30 }),
				firstName: t.String({ minLength: 1, maxLength: 100 }),
				lastName: t.String({ minLength: 1, maxLength: 100 })
			}),
			{ minItems: 1, maxItems: 5000 }
		)
	}),
	subjectsBody: t.Object({
		rows: t.Array(
			t.Object({
				line: t.Optional(t.Integer()),
				grade: t.Integer({ minimum: 1, maximum: 6 }),
				code: t.String({ minLength: 1, maxLength: 20 }),
				name: t.String({ minLength: 1, maxLength: 200 })
			}),
			{ minItems: 1, maxItems: 5000 }
		)
	})
};

export type ImportPeriodsInput = (typeof ImportModel.periodsBody)['static'];
export type ImportStudentsInput = (typeof ImportModel.studentsBody)['static'];
export type ImportSubjectsInput = (typeof ImportModel.subjectsBody)['static'];
