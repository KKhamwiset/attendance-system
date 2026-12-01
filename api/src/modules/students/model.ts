import { t } from 'elysia';

const studentBase = t.Object({
	code: t.String({ minLength: 1 }),
	number: t.Integer({ minimum: 1 }),
	prefix: t.String(),
	firstName: t.String({ minLength: 1 }),
	lastName: t.String({ minLength: 1 }),
	classroomId: t.String()
});

export const StudentModel = {
	listQuery: t.Object({
		classroomId: t.Optional(t.String())
	}),
	createBody: studentBase,
	updateBody: t.Partial(studentBase),
	uploadAvatarBody: t.Object({
		file: t.File({ maxSize: '2m' })
	})
};

export type CreateStudentInput = (typeof StudentModel.createBody)['static'];
export type UpdateStudentInput = (typeof StudentModel.updateBody)['static'];
