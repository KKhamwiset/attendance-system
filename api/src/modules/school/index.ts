import { Elysia } from 'elysia';
import { auth, requireAdmin } from '../../shared/auth';
import { SchoolModel } from './model';
import { SchoolService } from './service';

export const schoolController = new Elysia({ prefix: '/school' })
	.use(auth)
	.get('/', () => SchoolService.getInfo())
	.put('/', ({ user, body }) => SchoolService.updateName(requireAdmin(user), body.name), { body: SchoolModel.updateBody })
	.get('/logo', async () => {
		const { bytes, mimeType } = await SchoolService.getLogo();
		return new Response(bytes, {
			headers: {
				'content-type': mimeType,
				'cache-control': 'public, max-age=3600'
			}
		});
	})
	.put('/logo', ({ user, body }) => SchoolService.uploadLogo(requireAdmin(user), body.file), { body: SchoolModel.uploadLogoBody })
	.delete('/logo', ({ user }) => SchoolService.removeLogo(requireAdmin(user)));
