import { Elysia } from 'elysia';
import { auth, requireAdmin } from '../../shared/auth';
import { PeriodModel } from './model';
import { PeriodService } from './service';

// Public read; admin edits the school day's times.
export const periodController = new Elysia({ prefix: '/periods' })
	.use(auth)
	.get('/', () => PeriodService.list())
	.put(
		'/:number',
		({ user, params, body }) => {
			requireAdmin(user);
			return PeriodService.upsert(params.number, body);
		},
		{ body: PeriodModel.upsertBody }
	)
	.delete('/:number', ({ user, params }) => {
		requireAdmin(user);
		return PeriodService.remove(params.number);
	});
