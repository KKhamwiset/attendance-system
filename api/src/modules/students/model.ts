import { t } from 'elysia';

const studentBase = t.Object({
	code: t.String({ minLength: 1, maxLength: 30 }),
	number: t.Integer({ minimum: 1, maximum: 999 }),
	prefix: t.String({ maxLength: 30 }),
	firstName: t.String({ minLength: 1, maxLength: 100 }),
	lastName: t.String({ minLength: 1, maxLength: 100 }),
	classroomId: t.String({ maxLength: 40 })
});

export const StudentModel = {
	listQuery: t.Object({
		classroomId: t.Optional(t.String())
	}),
	createBody: studentBase,
	updateBody: t.Partial(t.Object({ ...studentBase.properties, nickname: t.Union([t.String({ maxLength: 30 }), t.Null()]) })),
	uploadAvatarBody: t.Object({
		file: t.File({ maxSize: '2m' })
	})
};

export type CreateStudentInput = (typeof StudentModel.createBody)['static'];
export type UpdateStudentInput = (typeof StudentModel.updateBody)['static'];
