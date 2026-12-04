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
		'/subjects',
		({ user, body }) => {
			return ImportService.importSubjects(requireAdmin(user), body.rows, body.skipped);
		},
		{ body: ImportModel.subjectsBody }
	)
	.post(
		'/teachers',
		({ user, body }) => {
			return ImportService.importTeachers(requireAdmin(user), body.rows, body.skipped);
		},
		{ body: ImportModel.teachersBody }
	)
	.post(
		'/classrooms',
		({ user, body }) => {
			return ImportService.importClassrooms(requireAdmin(user), body.classrooms, body.skipped);
		},
		{ body: ImportModel.classroomsBody }
	);
