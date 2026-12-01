import { Elysia } from 'elysia';
import { auth, requireAdmin } from '../../shared/auth';
import { ImportModel } from './model';
import { ImportService } from './service';

export const importController = new Elysia({ prefix: '/import' })
	.use(auth)
	.post(
		'/periods',
		({ user, body }) => {
			requireAdmin(user);
			return ImportService.importPeriods(body.rows);
		},
		{ body: ImportModel.periodsBody }
	)
	.post(
		'/students',
		({ user, body }) => {
			requireAdmin(user);
			return ImportService.importStudents(body.rows);
		},
		{ body: ImportModel.studentsBody }
	)
	.post(
		'/subjects',
		({ user, body }) => {
			requireAdmin(user);
			return ImportService.importSubjects(body.rows);
		},
		{ body: ImportModel.subjectsBody }
	);
