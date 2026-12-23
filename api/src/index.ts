import { Elysia, ValidationError } from 'elysia';
import { createHash } from 'node:crypto';
import { join, normalize, resolve, sep } from 'node:path';
import { Prisma } from './generated/prisma/client';
import { HttpError } from './shared/errors';
import { describeValidationError } from './shared/validation-messages';
import { authController } from './modules/auth';
import { scheduleController } from './modules/schedule';
import { studentController } from './modules/students';
import { classroomController } from './modules/classrooms';
import { teacherController } from './modules/teachers';
import { periodController } from './modules/periods';
import { subjectController } from './modules/subjects';
import { importController } from './modules/imports';
import { reportController, staffReportController } from './modules/reports';
import { attendanceController } from './modules/attendance';
import { schoolController } from './modules/school';
import { profileController } from './modules/profile';
import { auditLogController } from './modules/audit-logs';
import { calendarController } from './modules/calendar';
import { leaveController } from './modules/leaves';
import { behaviorController } from './modules/behavior';
import { lineController } from './modules/line';
import { faceController } from './modules/face';
import { staffLeaveController } from './modules/staff-leaves';
import { substitutionController } from './modules/substitutions';
import { budgetController } from './modules/budget';
import { dashboardController } from './modules/dashboard';
import { aiController } from './modules/ai';
import { LineService } from './modules/line/service';

const INTERNAL_ERROR_MESSAGE = 'เกิดข้อผิดพลาดในระบบ กรุณาลองใหม่อีกครั้ง — ถ้ายังไม่ได้ ให้แจ้งผู้ดูแลระบบ';

/** Defense-in-depth HTTP security headers attached to every API and SPA response. */
function applySecurityHeaders(headers: Record<string, string | number | undefined>) {
	headers['x-content-type-options'] = 'nosniff';
	headers['x-frame-options'] = 'DENY';
	headers['referrer-policy'] = 'strict-origin-when-cross-origin';
	headers['permissions-policy'] = 'camera=(self), microphone=(), geolocation=()';
	if (process.env.NODE_ENV === 'production') {
		headers['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
	}
}

// Every error reaches the browser as { message } in Thai. Unexpected errors are logged here and never sent as-is,
// so database/query details stay on the server.
export const app = new Elysia({ prefix: '/api' })
	.onAfterHandle({ as: 'global' }, ({ set }) => {
		applySecurityHeaders(set.headers);
	})
	.get('/health', () => ({ ok: true }))
	.onError({ as: 'global' }, ({ code, error, status, request }) => {
		if (error instanceof HttpError) {
			return status(error.code, { message: error.message });
		}
		if (error instanceof Prisma.PrismaClientKnownRequestError) {
			if (error.code === 'P2002') {
				return status(409, { message: 'ข้อมูลซ้ำกับที่มีอยู่แล้ว (เช่น รหัสนักเรียน ชื่อห้อง หรือรหัสวิชาในระดับชั้นเดียวกัน)' });
			}
			if (error.code === 'P2025') {
				return status(404, { message: 'ไม่พบข้อมูล อาจถูกลบไปแล้ว — ลองรีเฟรชหน้า' });
			}
			if (error.code === 'P2003') {
				return status(400, { message: 'ข้อมูลที่อ้างถึงไม่มีอยู่ในระบบ (เช่น ห้องหรือครูที่ถูกลบไปแล้ว) — ลองรีเฟรชหน้า' });
			}
		}
		if (error instanceof ValidationError) {
			return status(400, { message: describeValidationError(error) });
		}
		if (code === 'PARSE') {
			return status(400, { message: 'อ่านข้อมูลที่ส่งมาไม่ได้ — ลองใหม่อีกครั้ง' });
		}
		if (code === 'INVALID_FILE_TYPE') {
			return status(400, { message: 'ชนิดไฟล์ไม่ถูกต้อง' });
		}
		if (code === 'NOT_FOUND') {
			return status(404, { message: 'ไม่พบสิ่งที่ต้องการ' });
		}
		if (typeof code === 'number') {
			return;
		} // an explicit status(...) thrown by a handler: keep it as it is
		console.error(`[${request.method} ${new URL(request.url).pathname}]`, error);
		return status(500, { message: INTERNAL_ERROR_MESSAGE });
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
	.use(staffReportController)
	.use(attendanceController)
	.use(schoolController)
	.use(profileController)
	.use(auditLogController)
	.use(calendarController)
	.use(leaveController)
	.use(behaviorController)
	.use(lineController)
	.use(faceController)
	.use(staffLeaveController)
	.use(substitutionController)
	.use(budgetController)
	.use(dashboardController)
	.use(aiController);

/**
 * Content-Security-Policy for the SPA. Scripts: only this site, plus the build's own inline bootstrap script, allowed
 * by its hash (computed here from index.html, so a rebuild never needs this list edited). Styles allow inline
 * `style=` attributes (used by the app shell and components); fonts are self-hosted. 'wasm-unsafe-eval' lets the face
 * scanner compile onnxruntime's WebAssembly (served from this site); it does not allow JavaScript eval.
 */
export async function buildContentSecurityPolicy(indexHtml: string) {
	const inlineScripts = [...indexHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1]!);
	const scriptHashes = inlineScripts.map((script) => `'sha256-${createHash('sha256').update(script).digest('base64')}'`);
	return [
		"default-src 'self'",
		`script-src 'self' 'wasm-unsafe-eval' ${scriptHashes.join(' ')}`.trim(),
		"style-src 'self' 'unsafe-inline'",
		"font-src 'self' data:", // Vite inlines font subsets under 4 KB as data: URLs
		"img-src 'self' data: blob:",
		"connect-src 'self'",
		"object-src 'none'",
		"base-uri 'self'",
		"form-action 'self'",
		"frame-ancestors 'none'"
	].join('; ');
}

// In production (WEB_DIR set) the same server also serves the built SvelteKit SPA (web/build).
async function withWebApp(webDir: string) {
	const rootDir = resolve(webDir);
	const indexPath = join(rootDir, 'index.html');
	const contentSecurityPolicy = await buildContentSecurityPolicy(await Bun.file(indexPath).text());
	return new Elysia().use(app).get('/*', async ({ params, set }) => {
		applySecurityHeaders(set.headers);
		const filePath = resolve(rootDir, normalize(params['*'] || 'index.html'));
		if (filePath.startsWith(rootDir + sep) && (await Bun.file(filePath).exists())) {
			if (filePath.includes(`${sep}_app${sep}immutable${sep}`)) {
				set.headers['cache-control'] = 'public, max-age=31536000, immutable';
			}
			if (filePath.endsWith('.html')) {
				set.headers['content-security-policy'] = contentSecurityPolicy;
			}
			return Bun.file(filePath);
		}
		if (params['*'].startsWith('api/')) {
			return new Response(JSON.stringify({ message: 'ไม่พบสิ่งที่ต้องการ' }), { status: 404, headers: { 'content-type': 'application/json' } });
		}
		set.headers['content-security-policy'] = contentSecurityPolicy;
		return Bun.file(indexPath);
	});
}

if (import.meta.main) {
	const port = Number(process.env.PORT ?? 3000);
	(process.env.WEB_DIR ? await withWebApp(process.env.WEB_DIR) : app).listen(port);
	console.log(`API running at http://localhost:${port}/api`);
	LineService.startDailyPush();
}

export type App = typeof app;
