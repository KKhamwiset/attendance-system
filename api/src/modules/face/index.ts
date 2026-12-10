import { Elysia } from 'elysia';
import { auth } from '../../shared/auth';
import { FaceModel } from './model';
import { FaceService } from './service';

// Face check-in at the school gate: staff enroll students' faces, a staff-signed-in device at the gate scans.
export const faceController = new Elysia({ prefix: '/face' })
	.use(auth)
	.get('/enrollments', ({ user, query }) => FaceService.listEnrollments(user, query.classroomId), { query: FaceModel.enrollmentsQuery })
	.put('/students/:studentId', ({ user, params, body }) => FaceService.enroll(user, params.studentId, body), { body: FaceModel.enrollBody })
	.delete('/students/:studentId', ({ user, params }) => FaceService.removeEnrollment(user, params.studentId))
	.post('/scan', ({ user, body }) => FaceService.scan(user, body.descriptor), { body: FaceModel.scanBody })
	.get('/check-ins', ({ user, query }) => FaceService.listCheckIns(user, query), { query: FaceModel.listQuery });
