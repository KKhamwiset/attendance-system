import { Elysia } from 'elysia';
import { auth, requireAdmin } from '../../shared/auth';
import { TeacherModel } from './model';
import { TeacherService } from './service';

export const teacherController = new Elysia({ prefix: '/teachers' })
	.use(auth)
	// The admin chooses each teacher's 4-digit PIN.
	.post(
		'/',
		({ user, body }) => {
			requireAdmin(user);
			return TeacherService.create(body);
		},
		{ body: TeacherModel.createBody }
	)
	.patch(
		'/:id',
		({ user, params, body }) => {
			requireAdmin(user);
			return TeacherService.update(params.id, body);
		},
		{ body: TeacherModel.updateBody }
	)
	.put(
		'/:id/pin',
		({ user, params, body }) => {
			requireAdmin(user);
			return TeacherService.setPin(params.id, body.pin);
		},
		{ body: TeacherModel.setPinBody }
	)
	.put(
		'/:id/avatar',
		({ user, params, body }) => {
			requireAdmin(user);
			return TeacherService.uploadAvatar(params.id, body.file);
		},
		{ body: TeacherModel.uploadAvatarBody }
	)
	.delete('/:id/avatar', ({ user, params }) => {
		requireAdmin(user);
		return TeacherService.removeAvatar(params.id);
	})
	.delete('/:id', ({ user, params }) => {
		requireAdmin(user);
		return TeacherService.remove(params.id);
	});
