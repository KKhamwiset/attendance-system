import { Elysia } from 'elysia';
import { auth } from '../../shared/auth';
import { BehaviorModel } from './model';
import { BehaviorService } from './service';

export const behaviorController = new Elysia({ prefix: '/behavior' })
	.use(auth)
	.get('/', ({ user, query }) => BehaviorService.list(user, query), { query: BehaviorModel.listQuery })
	.post('/', ({ user, body }) => BehaviorService.create(user, body), { body: BehaviorModel.createBody })
	.put('/:id/photo', ({ user, params, body }) => BehaviorService.uploadPhoto(user, params.id, body.file), {
		body: BehaviorModel.photoBody
	})
	.get('/:id/photo', async ({ user, params }) => {
		const { bytes, mimeType } = await BehaviorService.getPhoto(user, params.id);
		return new Response(bytes, {
			headers: {
				'content-type': mimeType,
				'cache-control': 'private, max-age=60'
			}
		});
	})
	.delete('/:id', ({ user, params }) => BehaviorService.remove(user, params.id));
