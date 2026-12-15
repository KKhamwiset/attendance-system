import { t } from 'elysia';

export const AiModel = {
	askBody: t.Object({ question: t.String({ minLength: 1, maxLength: 500 }) }),
	documentBody: t.Object({ text: t.String({ minLength: 20, maxLength: 20000 }) }),
	lessonPlanBody: t.Object({
		subject: t.String({ minLength: 1, maxLength: 120 }),
		grade: t.Integer({ minimum: 1, maximum: 6 }),
		topic: t.String({ minLength: 1, maxLength: 300 }),
		minutes: t.Optional(t.Integer({ minimum: 20, maximum: 180 }))
	}),
	examBody: t.Object({
		content: t.String({ minLength: 5, maxLength: 4000 }),
		count: t.Optional(t.Integer({ minimum: 1, maximum: 20 }))
	}),
	supportPlanBody: t.Object({ studentId: t.String({ minLength: 1, maxLength: 64 }) }),
	imageBody: t.Object({ file: t.File({ maxSize: '5m' }) })
};
