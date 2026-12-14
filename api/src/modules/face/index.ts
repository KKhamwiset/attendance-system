import { Elysia } from 'elysia';
import { auth } from '../../shared/auth';
import { FaceModel } from './model';
import { FaceService } from './service';

// Face check-in at the school gate for students and teachers: staff enroll faces, a staff-signed-in device at the gate scans.
export const faceController = new Elysia({ prefix: '/face' })
	.use(auth)
	.get('/enrollments', ({ user, query }) => FaceService.listEnrollments(user, query.classroomId), { query: FaceModel.enrollmentsQuery })
	.put('/students/:studentId', ({ user, params, body }) => FaceService.enroll(user, params.studentId, body), { body: FaceModel.enrollBody })
	.delete('/students/:studentId', ({ user, params }) => FaceService.removeEnrollment(user, params.studentId))
	.get('/teacher-enrollments', ({ user }) => FaceService.listTeacherEnrollments(user))
	.put('/teachers/:teacherId', ({ user, params, body }) => FaceService.enrollTeacher(user, params.teacherId, body), { body: FaceModel.enrollBody })
	.delete('/teachers/:teacherId', ({ user, params }) => FaceService.removeTeacherEnrollment(user, params.teacherId))
	.post('/scan', ({ user, body }) => FaceService.scan(user, body.descriptor), { body: FaceModel.scanBody })
	.get('/check-ins', ({ user, query }) => FaceService.listCheckIns(user, query), { query: FaceModel.listQuery });
