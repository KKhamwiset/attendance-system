import { t } from 'elysia';

export const ClassroomModel = {
	createBody: t.Object({
		name: t.String({ minLength: 1, maxLength: 50 }),
		grade: t.Integer({ minimum: 1, maximum: 6 }),
		room: t.String({ minLength: 1, maxLength: 100 }),
		homeroomTeacherIds: t.Array(t.String())
	}),
	updateBody: t.Object({
		name: t.Optional(t.String({ minLength: 1 })),
		grade: t.Optional(t.Integer({ minimum: 1, maximum: 6 })),
		room: t.Optional(t.String({ minLength: 1 })),
		homeroomTeacherIds: t.Optional(t.Array(t.String()))
	}),
	timetableBody: t.Object({
		file: t.File({ maxSize: '20m' })
	})
};

export type CreateClassroomInput = (typeof ClassroomModel.createBody)['static'];
export type UpdateClassroomInput = (typeof ClassroomModel.updateBody)['static'];
