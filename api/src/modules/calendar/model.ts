import { t } from 'elysia';
import { DateSchema } from '../../shared/schemas';

export const CalendarModel = {
	createTermBody: t.Object({
		year: t.Integer({ minimum: 2500, maximum: 2700 }),
		semester: t.Integer({ minimum: 1, maximum: 3 }),
		name: t.Optional(t.String({ maxLength: 100 })),
		startDate: DateSchema,
		endDate: DateSchema,
		isActive: t.Optional(t.Boolean())
	}),
	updateTermBody: t.Object({
		year: t.Optional(t.Integer({ minimum: 2500, maximum: 2700 })),
		semester: t.Optional(t.Integer({ minimum: 1, maximum: 3 })),
		name: t.Optional(t.String({ maxLength: 100 })),
		startDate: t.Optional(DateSchema),
		endDate: t.Optional(DateSchema),
		isActive: t.Optional(t.Boolean())
	}),
	createHolidayBody: t.Object({
		date: DateSchema,
		name: t.String({ minLength: 1, maxLength: 150 })
	}),
	promoteBody: t.Object({
		academicYear: t.Integer({ minimum: 2500, maximum: 2700 })
	})
};

export type CreateTermInput = (typeof CalendarModel.createTermBody)['static'];
export type UpdateTermInput = (typeof CalendarModel.updateTermBody)['static'];
export type CreateHolidayInput = (typeof CalendarModel.createHolidayBody)['static'];
export type PromoteInput = (typeof CalendarModel.promoteBody)['static'];
