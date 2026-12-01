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
	.post(
		'/',
		({ user, body }) => {
			requireAdmin(user);
			return SubjectService.create(body);
		},
		{ body: SubjectModel.createBody }
	)
	.patch(
		'/:id',
		({ user, params, body }) => {
			requireAdmin(user);
			return SubjectService.update(params.id, body);
		},
		{ body: SubjectModel.updateBody }
	)
	.delete('/:id', ({ user, params }) => {
		requireAdmin(user);
		return SubjectService.remove(params.id);
	});
