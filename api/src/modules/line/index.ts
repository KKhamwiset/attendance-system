import { Elysia } from 'elysia';
import { auth } from '../../shared/auth';
import { LineModel } from './model';
import { LineService } from './service';

// LINE bot for the rooms' LINE groups: LINE calls /webhook; the web binds a group to a room with a one-time code.
export const lineController = new Elysia({ prefix: '/line' })
	.use(auth)
	// The body stays raw: the signature is checked against the exact bytes LINE sent.
	.post('/webhook', async ({ request }) => LineService.handleWebhook(await request.text(), request.headers.get('x-line-signature')), {
		parse: 'none'
	})
	.get('/status', ({ user }) => LineService.getStatus(user))
	.post('/bind-codes', ({ user, body }) => LineService.createBindCode(user, body.classroomId), { body: LineModel.bindCodeBody })
	.get('/groups', ({ user, query }) => LineService.listGroups(user, query.classroomId), { query: LineModel.groupsQuery })
	.delete('/groups/:groupId', ({ user, params }) => LineService.unbindGroup(user, params.groupId));
