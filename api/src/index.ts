import { Elysia } from 'elysia';
import { join, normalize, resolve, sep } from 'node:path';
import { Prisma } from './generated/prisma/client';
import { HttpError } from './shared/auth';
import { authController } from './modules/auth';
import { scheduleController } from './modules/schedule';
import { studentController } from './modules/students';
import { classroomController } from './modules/classrooms';
import { teacherController } from './modules/teachers';
import { periodController } from './modules/periods';
import { subjectController } from './modules/subjects';
import { importController } from './modules/imports';
import { reportController } from './modules/reports';
import { attendanceController } from './modules/attendance';
import { schoolController } from './modules/school';
import { profileController } from './modules/profile';

export const app = new Elysia({ prefix: '/api' })
	.onError({ as: 'global' }, ({ error, status }) => {
		if (error instanceof HttpError) return status(error.code, { message: error.message });
		if (error instanceof Prisma.PrismaClientKnownRequestError) {
			if (error.code === 'P2002')
				return status(409, { message: 'ข้อมูลซ้ำกับที่มีอยู่แล้ว (เช่น รหัสนักเรียน ชื่อห้อง หรือรหัสวิชาในระดับชั้นเดียวกัน)' });
			if (error.code === 'P2025') return status(404, { message: 'ไม่พบข้อมูล' });
		}
	})
	.use(authController)
	.use(scheduleController)
	.use(studentController)
	.use(classroomController)
	.use(teacherController)
	.use(periodController)
	.use(subjectController)
	.use(importController)
	.use(reportController)
	.use(attendanceController)
	.use(schoolController)
	.use(profileController);

// In production (WEB_DIR set) the same server also serves the built SvelteKit SPA (web/build).
function withWebApp(webDir: string) {
	const rootDir = resolve(webDir);
	return new Elysia().use(app).get('/*', async ({ params, set }) => {
		const filePath = resolve(rootDir, normalize(params['*'] || 'index.html'));
		if (filePath.startsWith(rootDir + sep) && (await Bun.file(filePath).exists())) {
			if (filePath.includes(`${sep}_app${sep}immutable${sep}`)) set.headers['cache-control'] = 'public, max-age=31536000, immutable';
			return Bun.file(filePath);
		}
		if (params['*'].startsWith('api/')) return new Response('Not found', { status: 404 });
		return Bun.file(join(rootDir, 'index.html'));
	});
}

if (import.meta.main) {
	const port = Number(process.env.PORT ?? 3000);
	(process.env.WEB_DIR ? withWebApp(process.env.WEB_DIR) : app).listen(port);
	console.log(`API running at http://localhost:${port}/api`);
}

export type App = typeof app;
