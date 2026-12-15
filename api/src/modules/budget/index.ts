import { Elysia } from 'elysia';
import { auth } from '../../shared/auth';
import { BudgetModel } from './model';
import { BudgetService } from './service';

export const budgetController = new Elysia({ prefix: '/budget' })
	.use(auth)
	.get('/projects', ({ user, query }) => BudgetService.list(user, query.fiscalYear), { query: BudgetModel.listQuery })
	.post('/projects', ({ user, body }) => BudgetService.saveProject(user, null, body), { body: BudgetModel.projectBody })
	.put('/projects/:id', ({ user, params, body }) => BudgetService.saveProject(user, params.id, body), { body: BudgetModel.projectBody })
	.delete('/projects/:id', ({ user, params }) => BudgetService.removeProject(user, params.id))
	.get('/projects/:id/expenses', ({ user, params }) => BudgetService.expenses(user, params.id))
	.post('/projects/:id/expenses', ({ user, params, body }) => BudgetService.addExpense(user, params.id, body), {
		body: BudgetModel.expenseBody
	})
	.delete('/expenses/:id', ({ user, params }) => BudgetService.removeExpense(user, params.id));
