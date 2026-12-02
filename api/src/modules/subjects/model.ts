import { t } from 'elysia';

export const SubjectModel = {
	createBody: t.Object({
		grade: t.Integer({ minimum: 1, maximum: 6 }),
		code: t.String({ minLength: 1, maxLength: 20 }),
		name: t.String({ minLength: 1, maxLength: 200 })
	}),
	updateBody: t.Object({
		code: t.Optional(t.String({ minLength: 1, maxLength: 20 })),
		name: t.Optional(t.String({ minLength: 1 }))
	})
};

export type CreateSubjectInput = (typeof SubjectModel.createBody)['static'];
export type UpdateSubjectInput = (typeof SubjectModel.updateBody)['static'];
