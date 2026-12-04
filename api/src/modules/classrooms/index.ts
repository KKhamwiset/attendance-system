import { Elysia } from 'elysia';
import { auth, requireAdmin } from '../../shared/auth';
import { ClassroomModel } from './model';
import { ClassroomService } from './service';

export const classroomController = new Elysia({ prefix: '/classrooms' })
	.use(auth)
	.post('/', ({ user, body }) => ClassroomService.create(requireAdmin(user), body), { body: ClassroomModel.createBody })
	.put('/timetables', ({ user, body }) => ClassroomService.importTimetables(requireAdmin(user), body.file), { body: ClassroomModel.timetableBody })
	.patch('/:id', ({ user, params, body }) => ClassroomService.update(user, params.id, body), { body: ClassroomModel.updateBody })
	.delete('/:id/timetable', ({ user, params }) => ClassroomService.removeTimetable(requireAdmin(user), params.id))
	.delete('/:id', ({ user, params }) => ClassroomService.remove(requireAdmin(user), params.id));
