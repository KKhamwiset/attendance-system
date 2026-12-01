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
			return AttendanceService.listByDate(query.date);
		},
		{ query: AttendanceModel.listQuery }
	)
	.put(
		'/',
		({ user, body }) => {
			const signedInTeacher = requireTeacher(user);
			return AttendanceService.saveSession(signedInTeacher.teacherId, body);
		},
		{ body: AttendanceModel.saveBody }
	);
