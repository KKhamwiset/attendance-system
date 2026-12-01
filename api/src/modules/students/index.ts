import { Elysia } from 'elysia';
import { auth, requireUser } from '../../shared/auth';
import { StudentModel } from './model';
import { StudentService } from './service';

export const studentController = new Elysia({ prefix: '/students' })
	.use(auth)
	// Any teacher may take attendance in any room, so every signed-in user can read all rosters.
	.get(
		'/',
		({ user, query }) => {
			requireUser(user);
			return StudentService.list(query.classroomId);
		},
		{ query: StudentModel.listQuery }
	)
	.post('/', ({ user, body }) => StudentService.create(user, body), { body: StudentModel.createBody })
	.patch('/:id', ({ user, params, body }) => StudentService.update(user, params.id, body), { body: StudentModel.updateBody })
	.delete('/:id', ({ user, params }) => StudentService.remove(user, params.id));
