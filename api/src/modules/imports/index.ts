import { Elysia } from 'elysia';
import { auth, requireAdmin } from '../../shared/auth';
import { ImportModel } from './model';
import { ImportService } from './service';

export const importController = new Elysia({ prefix: '/import' })
	.use(auth)
	.post(
		'/periods',
		({ user, body }) => {
			return ImportService.importPeriods(requireAdmin(user), body.rows, body.skipped);
		},
		{ body: ImportModel.periodsBody }
	)
	.post(
		'/students',
		({ user, body }) => {
			return ImportService.importStudents(requireAdmin(user), body.rows, body.skipped);
		},
		{ body: ImportModel.studentsBody }
	)
	.post(
		'/subjects',
		({ user, body }) => {
			return ImportService.importSubjects(requireAdmin(user), body.rows, body.skipped);
		},
		{ body: ImportModel.subjectsBody }
	)
	.post(
		'/classrooms',
		({ user, body }) => {
			return ImportService.importClassrooms(requireAdmin(user), body.classrooms, body.skipped);
		},
		{ body: ImportModel.classroomsBody }
	);
