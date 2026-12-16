import { Elysia } from 'elysia';
import { auth, requireAdmin } from '../../shared/auth';
import { TeacherModel } from './model';
import { TeacherService } from './service';

export const teacherController = new Elysia({ prefix: '/teachers' })
	.use(auth)
	// The admin chooses each teacher's 4-digit PIN.
	.post('/', ({ user, body }) => TeacherService.create(requireAdmin(user), body), { body: TeacherModel.createBody })
	.patch('/:id', ({ user, params, body }) => TeacherService.update(requireAdmin(user), params.id, body), { body: TeacherModel.updateBody })
	// Many teachers at once: the server draws a random PIN for each and returns them once, for the printed handout.
	.post('/pins', ({ user, body }) => TeacherService.generatePins(requireAdmin(user), body.teacherIds), { body: TeacherModel.bulkPinsBody })
	.put('/:id/pin', ({ user, params, body }) => TeacherService.setPin(requireAdmin(user), params.id, body.pin), { body: TeacherModel.setPinBody })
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
	.delete('/:id', ({ user, params }) => TeacherService.remove(requireAdmin(user), params.id));
