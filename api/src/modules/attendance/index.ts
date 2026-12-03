import { Elysia } from 'elysia';
import { auth, requireTeacher, requireUser } from '../../shared/auth';
import { AttendanceModel } from './model';
import { AttendanceService } from './service';

// Attendance: one session per classroom + date + period.
export const attendanceController = new Elysia({ prefix: '/attendance' })
	.use(auth)
	.get(
		'/',
		({ user, query }) => {
			requireUser(user);
			return AttendanceService.listByDate(query.date, query.classroomId);
		},
		{ query: AttendanceModel.listQuery }
	)
	.put(
		'/',
		({ user, body }) => {
			const signedInTeacher = requireTeacher(user);
			return AttendanceService.saveSession(signedInTeacher, body);
		},
		{ body: AttendanceModel.saveBody }
	)
	.get('/:id/photo', async ({ user, params }) => {
		requireUser(user);
		const { bytes, mimeType } = await AttendanceService.getPhoto(params.id);
		return new Response(bytes, {
			headers: {
				'content-type': mimeType,
				'cache-control': 'private, max-age=60'
			}
		});
	})
	.put(
		'/:id/photo',
		({ user, params, body }) => {
			const signedInTeacher = requireTeacher(user);
			return AttendanceService.uploadPhoto(signedInTeacher, params.id, body.file);
		},
		{ body: AttendanceModel.photoBody }
	)
	.delete('/:id/photo', ({ user, params }) => {
		const signedInUser = requireUser(user);
		return AttendanceService.removePhoto(signedInUser, params.id);
	});
