import { t } from 'elysia';

export const TeacherModel = {
	createBody: t.Object({
		name: t.String({ minLength: 1, maxLength: 100 }),
		pin: t.String({ maxLength: 12 }),
		homeroomClassroomIds: t.Array(t.String()),
		subjectIds: t.Optional(t.Array(t.String()))
	}),
	updateBody: t.Object({
		name: t.Optional(t.String({ minLength: 1, maxLength: 100 })),
		homeroomClassroomIds: t.Optional(t.Array(t.String())),
		subjectIds: t.Optional(t.Array(t.String()))
	}),
	setPinBody: t.Object({
		pin: t.String({ maxLength: 12 })
	}),
	uploadAvatarBody: t.Object({
		file: t.File({ maxSize: '2m' })
	})
};

export type CreateTeacherInput = (typeof TeacherModel.createBody)['static'];
export type UpdateTeacherInput = (typeof TeacherModel.updateBody)['static'];
