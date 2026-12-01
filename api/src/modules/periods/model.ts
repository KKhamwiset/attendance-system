import { t } from 'elysia';
import { TimeSchema } from '../../shared/schemas';

export const PeriodModel = {
	upsertBody: t.Object({
		start: TimeSchema,
		end: TimeSchema
	})
};

export type UpsertPeriodInput = (typeof PeriodModel.upsertBody)['static'];
