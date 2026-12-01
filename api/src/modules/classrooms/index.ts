import { Elysia } from 'elysia';
import { auth, requireAdmin } from '../../shared/auth';
import { ClassroomModel } from './model';
import { ClassroomService } from './service';

export const classroomController = new Elysia({ prefix: '/classrooms' })
	.use(auth)
	.post(
		'/',
		({ user, body }) => {
			requireAdmin(user);
			return ClassroomService.create(body);
		},
		{ body: ClassroomModel.createBody }
	)
	.patch('/:id', ({ user, params, body }) => ClassroomService.update(user, params.id, body), { body: ClassroomModel.updateBody })
	.delete('/:id', ({ user, params }) => {
		requireAdmin(user);
		return ClassroomService.remove(params.id);
	});
