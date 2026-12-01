import { Elysia } from 'elysia';
import { auth, requireAdmin } from '../../shared/auth';
import { SchoolModel } from './model';
import { SchoolService } from './service';

export const schoolController = new Elysia({ prefix: '/school' })
	.use(auth)
	.get('/', () => SchoolService.getInfo())
	.put(
		'/',
		({ user, body }) => {
			requireAdmin(user);
			return SchoolService.updateName(body.name);
		},
		{ body: SchoolModel.updateBody }
	)
	.get('/logo', async () => {
		const { bytes, mimeType } = await SchoolService.getLogo();
		return new Response(bytes, {
			headers: {
				'content-type': mimeType,
				'cache-control': 'public, max-age=3600'
			}
		});
	})
	.put(
		'/logo',
		({ user, body }) => {
			requireAdmin(user);
			return SchoolService.uploadLogo(body.file);
		},
		{ body: SchoolModel.uploadLogoBody }
	)
	.delete('/logo', ({ user }) => {
		requireAdmin(user);
		return SchoolService.removeLogo();
	});
