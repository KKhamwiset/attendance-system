import { Elysia } from 'elysia';
import { auth, requireUser } from '../../shared/auth';
import { ProfileModel } from './model';
import { ProfileService } from './service';

export const profileController = new Elysia({ prefix: '/profile' })
	.use(auth)
	.get('/', ({ user }) => requireUser(user))
	.patch('/', ({ user, body }) => ProfileService.updateOwnName(requireUser(user), body.name), {
		body: ProfileModel.updateBody
	})
	.put('/avatar', ({ user, body }) => ProfileService.uploadOwnAvatar(requireUser(user), body.file), {
		body: ProfileModel.uploadAvatarBody
	})
	.delete('/avatar', ({ user }) => ProfileService.removeOwnAvatar(requireUser(user)))
	.get('/avatar/admin/:id', async ({ params }) => {
		const { bytes, mimeType } = await ProfileService.getAdminAvatar(params.id);
		return new Response(bytes, {
			headers: { 'content-type': mimeType, 'cache-control': 'public, max-age=3600' }
		});
	})
	.get('/avatar/teacher/:id', async ({ params }) => {
		const { bytes, mimeType } = await ProfileService.getTeacherAvatar(params.id);
		return new Response(bytes, {
			headers: { 'content-type': mimeType, 'cache-control': 'public, max-age=3600' }
		});
	})
	// Student photos are of minors: signed-in staff only (student ids appear in the public search, so no open URL).
	.get('/avatar/student/:id', async ({ user, params }) => {
		requireUser(user);
		const { bytes, mimeType } = await ProfileService.getStudentAvatar(params.id);
		return new Response(bytes, {
			headers: { 'content-type': mimeType, 'cache-control': 'private, max-age=3600' }
		});
	});
