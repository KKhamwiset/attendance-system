import { Elysia } from 'elysia';
import { auth, requireAdmin } from '../../shared/auth';
import { SchoolModel } from './model';
import { SchoolService, type SchoolImage } from './service';

const serveImage = async (kind: SchoolImage) => {
	const { bytes, mimeType } = await SchoolService.getImage(kind);
	return new Response(bytes, { headers: { 'content-type': mimeType, 'cache-control': 'public, max-age=3600' } });
};

export const schoolController = new Elysia({ prefix: '/school' })
	.use(auth)
	.get('/', () => SchoolService.getInfo())
	.put('/', ({ user, body }) => SchoolService.updateName(requireAdmin(user), body.name), { body: SchoolModel.updateBody })
	.get('/logo', () => serveImage('logo'))
	.put('/logo', ({ user, body }) => SchoolService.uploadImage(requireAdmin(user), 'logo', body.file), { body: SchoolModel.uploadImageBody })
	.delete('/logo', ({ user }) => SchoolService.removeImage(requireAdmin(user), 'logo'))
	.get('/background', () => serveImage('background'))
	.put('/background', ({ user, body }) => SchoolService.uploadImage(requireAdmin(user), 'background', body.file), { body: SchoolModel.uploadImageBody })
	.delete('/background', ({ user }) => SchoolService.removeImage(requireAdmin(user), 'background'));
