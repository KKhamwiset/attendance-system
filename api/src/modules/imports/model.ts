import { t } from 'elysia';
import { TimeSchema } from '../../shared/schemas';
import { ClassroomModel } from '../classrooms/model';
import { StudentModel } from '../students/model';

const SkippedLinesSchema = t.Optional(t.Array(t.String({ maxLength: 300 }), { maxItems: 500 }));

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
		),
		skipped: SkippedLinesSchema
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
		),
		skipped: SkippedLinesSchema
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
		),
		skipped: SkippedLinesSchema
	}),

	classroomsBody: t.Object({
		classrooms: t.Array(
			t.Composite([
				t.Pick(ClassroomModel.createBody, ['name', 'grade']),
				t.Object({
					room: t.Optional(t.String({ maxLength: 100 })),
					teacherNames: t.Optional(t.Array(t.String({ minLength: 1, maxLength: 150 }))),
					students: t.Array(
						t.Composite([
							t.Omit(StudentModel.createBody, ['classroomId']),
							t.Object({ line: t.Optional(t.Integer()) })
						]),
						{ maxItems: 200 }
					)
				})
			]),
			{ minItems: 1, maxItems: 100 }
		),
		skipped: SkippedLinesSchema
	})
};

export type ImportPeriodsInput = (typeof ImportModel.periodsBody)['static'];
export type ImportStudentsInput = (typeof ImportModel.studentsBody)['static'];
export type ImportSubjectsInput = (typeof ImportModel.subjectsBody)['static'];
export type ImportClassroomsInput = (typeof ImportModel.classroomsBody)['static'];
