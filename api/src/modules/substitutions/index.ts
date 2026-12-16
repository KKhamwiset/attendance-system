import { Elysia } from 'elysia';
import { auth } from '../../shared/auth';
import { SubstitutionModel } from './model';
import { SubstitutionService } from './service';

export const substitutionController = new Elysia({ prefix: '/substitutions' })
	.use(auth)
	.get('/', ({ user, query }) => SubstitutionService.day(user, query.date), { query: SubstitutionModel.dateQuery })
	.get('/candidates', ({ user, query }) => SubstitutionService.candidates(user, query.date, query.period, query.subject), {
		query: SubstitutionModel.candidatesQuery
	})
	.get('/mine', ({ user }) => SubstitutionService.mine(user))
	.post('/', ({ user, body }) => SubstitutionService.assign(user, body), { body: SubstitutionModel.assignBody })
	.delete('/:id', ({ user, params }) => SubstitutionService.remove(user, params.id));
