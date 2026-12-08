import { Elysia } from 'elysia';
import { auth } from '../../shared/auth';
import { LeaveModel } from './model';
import { LeaveService } from './service';

export const leaveController = new Elysia({ prefix: '/leaves' })
	.use(auth)
	.get('/', ({ user, query }) => LeaveService.list(user, query), { query: LeaveModel.listQuery })
	.post('/', ({ user, body }) => LeaveService.create(user, body), { body: LeaveModel.createBody })
	.put('/:id/attachment', ({ user, params, body }) => LeaveService.uploadAttachment(user, params.id, body.file), {
		body: LeaveModel.attachmentBody
	})
	.get('/:id/attachment', async ({ user, params }) => {
		const { bytes, mimeType } = await LeaveService.getAttachment(user, params.id);
		return new Response(bytes, {
			headers: {
				'content-type': mimeType,
				'cache-control': 'private, max-age=60'
			}
		});
	})
	.patch('/:id/review', ({ user, params, body }) => LeaveService.review(user, params.id, body), {
		body: LeaveModel.reviewBody
	})
	.delete('/:id', ({ user, params }) => LeaveService.remove(user, params.id));
