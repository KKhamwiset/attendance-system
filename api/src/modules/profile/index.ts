import { Elysia } from 'elysia';
import { auth, requireSignedIn, requireUser } from '../../shared/auth';
import { ProfileModel } from './model';
import { ProfileService } from './service';

export const profileController = new Elysia({ prefix: '/profile' })
	.use(auth)
	.patch('/', ({ user, body }) => ProfileService.updateOwnName(requireSignedIn(user), body.name), {
		body: ProfileModel.updateBody
	})
	.patch('/nickname', ({ user, body }) => ProfileService.updateOwnNickname(requireSignedIn(user), body.nickname), {
		body: ProfileModel.updateNicknameBody
	})
	.put('/avatar', ({ user, body }) => ProfileService.uploadOwnAvatar(requireSignedIn(user), body.file), {
		body: ProfileModel.uploadAvatarBody
	})
	.delete('/avatar', ({ user }) => ProfileService.removeOwnAvatar(requireSignedIn(user)))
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
	// Student photos are of minors: signed-in staff, or the student themself (student ids appear in the public search, so no open URL).
	.get('/avatar/student/:id', async ({ user, params }) => {
		const viewer = requireSignedIn(user);
		if (!(viewer.role === 'STUDENT' && viewer.id === params.id)) {
			requireUser(user);
		}
		const { bytes, mimeType } = await ProfileService.getStudentAvatar(params.id);
		return new Response(bytes, {
			headers: { 'content-type': mimeType, 'cache-control': 'private, max-age=3600' }
		});
	});
