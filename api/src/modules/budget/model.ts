import { t } from 'elysia';
import { DateSchema } from '../../shared/schemas';

export const DepartmentSchema = t.Union([t.Literal('ACADEMIC'), t.Literal('PERSONNEL'), t.Literal('BUDGET'), t.Literal('GENERAL')]);
const Money = t.Number({ minimum: 0, maximum: 999_999_999 });

export const BudgetModel = {
	listQuery: t.Object({ fiscalYear: t.Optional(t.Numeric({ minimum: 2500, maximum: 2700 })) }),
	projectBody: t.Object({
		fiscalYear: t.Integer({ minimum: 2500, maximum: 2700 }),
		name: t.String({ minLength: 1, maxLength: 200 }),
		department: DepartmentSchema,
		ownerName: t.Optional(t.Nullable(t.String({ maxLength: 120 }))),
		budget: Money,
		progress: t.Optional(t.Integer({ minimum: 0, maximum: 100 })),
		note: t.Optional(t.Nullable(t.String({ maxLength: 1000 })))
	}),
	expenseBody: t.Object({
		date: DateSchema,
		description: t.String({ minLength: 1, maxLength: 300 }),
		vendor: t.Optional(t.Nullable(t.String({ maxLength: 200 }))),
		amount: t.Number({ exclusiveMinimum: 0, maximum: 999_999_999 })
	})
};
