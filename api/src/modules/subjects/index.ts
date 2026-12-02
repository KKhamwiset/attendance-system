import { Elysia } from 'elysia';
import { auth, requireAdmin, requireUser } from '../../shared/auth';
import { SubjectModel } from './model';
import { SubjectService } from './service';

// Subjects per grade; admin edits, teachers get suggestions.
export const subjectController = new Elysia({ prefix: '/subjects' })
	.use(auth)
	.get('/', ({ user }) => {
		requireUser(user);
		return SubjectService.list();
	})
	.post('/', ({ user, body }) => SubjectService.create(requireAdmin(user), body), { body: SubjectModel.createBody })
	.patch('/:id', ({ user, params, body }) => SubjectService.update(requireAdmin(user), params.id, body), { body: SubjectModel.updateBody })
	.delete('/:id', ({ user, params }) => SubjectService.remove(requireAdmin(user), params.id));
