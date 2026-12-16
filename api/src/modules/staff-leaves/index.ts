import { Elysia } from 'elysia';
import { auth } from '../../shared/auth';
import { StaffLeaveModel } from './model';
import { StaffLeaveService } from './service';

export const staffLeaveController = new Elysia({ prefix: '/staff-leaves' })
	.use(auth)
	.get('/', ({ user, query }) => StaffLeaveService.list(user, query), { query: StaffLeaveModel.listQuery })
	.post('/', ({ user, body }) => StaffLeaveService.create(user, body), { body: StaffLeaveModel.createBody })
	.patch('/:id/review', ({ user, params, body }) => StaffLeaveService.review(user, params.id, body), {
		body: StaffLeaveModel.reviewBody
	})
	.delete('/:id', ({ user, params }) => StaffLeaveService.remove(user, params.id));
