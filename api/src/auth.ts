import { Elysia } from 'elysia';
import { jwt } from '@elysiajs/jwt';
import { prisma } from './db';

export interface AuthUser {
	id: string;
	role: 'ADMIN' | 'TEACHER';
	teacherId: string | null;
	name: string;
	/** Admin login email; empty for teachers (they sign in with a PIN). */
	email: string;
}

export class HttpError extends Error {
	constructor(
		public code: number,
		message: string
	) {
		super(message);
	}
}

const secret = process.env.JWT_SECRET;
if (!secret) throw new Error('JWT_SECRET is not set (see .env.example)');

/** Token lifetimes: teachers' devices stay signed in about a school term; admins sign in again weekly. */
export const TEACHER_TOKEN_EXPIRY = '180d';
export const ADMIN_TOKEN_EXPIRY = '7d';

/**
 * Adds `jwt` and the current `user` (or null) to every request context.
 * Teacher tokens: { sub: teacherId, kind: 'teacher', v: tokenVersion } — rejected once the
 * teacher's tokenVersion moves on (PIN reset/change). Admin tokens: { sub: userId, kind: 'admin', v } — same idea,
 * bumped on password change.
 */
export const auth = new Elysia({ name: 'auth' })
	.use(jwt({ name: 'jwt', secret, exp: ADMIN_TOKEN_EXPIRY }))
	.derive({ as: 'scoped' }, async ({ headers, jwt }) => {
		const token = headers.authorization?.replace(/^Bearer /, '');
		const payload = token ? await jwt.verify(token) : false;
		if (!payload || typeof payload.sub !== 'string') return { user: null as AuthUser | null };

		if (payload.kind === 'teacher') {
			const teacher = await prisma.teacher.findUnique({ where: { id: payload.sub } });
			const isValid = teacher && teacher.pinHash && payload.v === teacher.tokenVersion;
			return {
				user: isValid ? ({ id: teacher.id, role: 'TEACHER', teacherId: teacher.id, name: teacher.name, email: '' } as AuthUser) : null
			};
		}
		const admin = await prisma.user.findUnique({ where: { id: payload.sub } });
		// Tokens from before versioning carry no `v`: treat as 0 so they stay valid until the first password change.
		const isValid = admin?.role === 'ADMIN' && (payload.v ?? 0) === admin.tokenVersion;
		return {
			user: isValid ? ({ id: admin.id, role: 'ADMIN', teacherId: null, name: 'ผู้ดูแลระบบ', email: admin.email } as AuthUser) : null
		};
	});

export function requireUser(user: AuthUser | null): AuthUser {
	if (!user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
	return user;
}
export function requireAdmin(user: AuthUser | null): AuthUser {
	const signedInUser = requireUser(user);
	if (signedInUser.role !== 'ADMIN') throw new HttpError(403, 'เฉพาะผู้ดูแลระบบ');
	return signedInUser;
}
export function requireTeacher(user: AuthUser | null): AuthUser & { teacherId: string } {
	const signedInUser = requireUser(user);
	if (!signedInUser.teacherId) throw new HttpError(403, 'เฉพาะครู');
	return signedInUser as AuthUser & { teacherId: string };
}

/** Admin, or a homeroom teacher of the classroom. */
export async function requireManage(user: AuthUser | null, classroomId: string) {
	const signedInUser = requireUser(user);
	if (signedInUser.role === 'ADMIN') return signedInUser;
	const isHomeroomTeacher = await prisma.classroom.count({
		where: { id: classroomId, homeroomTeachers: { some: { id: signedInUser.teacherId ?? '' } } }
	});
	if (!isHomeroomTeacher) throw new HttpError(403, 'คุณไม่ใช่ครูประจำชั้นของห้องนี้');
	return signedInUser;
}

// ---------- PIN ----------

/** 4-digit PIN, chosen by the admin (and changeable by the teacher). Stored only as a hash. */
export const PIN_PATTERN = /^\d{4}$/;
export const PIN_FORMAT_MESSAGE = 'PIN ต้องเป็นตัวเลข 4 หลัก';
const MAX_WRONG_PINS = 5;
const PIN_LOCK_DURATION_MS = 15 * 60_000;

/**
 * Check a teacher's PIN with lockout: 5 wrong in a row locks that teacher for 15 minutes.
 * Returns the teacher on success, throws HttpError otherwise.
 */
export async function verifyTeacherPin(teacherId: string, pin: string) {
	const teacher = await prisma.teacher.findUnique({ where: { id: teacherId } });
	if (!teacher) throw new HttpError(401, 'ชื่อหรือ PIN ไม่ถูกต้อง');
	if (!teacher.pinHash) throw new HttpError(403, 'ยังไม่ได้ตั้ง PIN — กรุณาติดต่อผู้ดูแลระบบ');
	if (teacher.pinLockedUntil && teacher.pinLockedUntil > new Date()) {
		const minutesLeft = Math.ceil((teacher.pinLockedUntil.getTime() - Date.now()) / 60_000);
		throw new HttpError(429, `ใส่ PIN ผิดหลายครั้ง ลองใหม่ในอีก ${minutesLeft} นาที`);
	}
	if (await Bun.password.verify(pin, teacher.pinHash)) {
		if (teacher.pinFailedCount || teacher.pinLockedUntil)
			await prisma.teacher.update({ where: { id: teacher.id }, data: { pinFailedCount: 0, pinLockedUntil: null } });
		return teacher;
	}
	const failedCount = teacher.pinFailedCount + 1;
	const shouldLock = failedCount >= MAX_WRONG_PINS;
	await prisma.teacher.update({
		where: { id: teacher.id },
		data: shouldLock ? { pinFailedCount: 0, pinLockedUntil: new Date(Date.now() + PIN_LOCK_DURATION_MS) } : { pinFailedCount: failedCount }
	});
	throw new HttpError(
		shouldLock ? 429 : 401,
		shouldLock ? 'ใส่ PIN ผิด 5 ครั้ง ล็อกไว้ 15 นาที' : `PIN ไม่ถูกต้อง (เหลืออีก ${MAX_WRONG_PINS - failedCount} ครั้ง)`
	);
}

// ---------- per-IP limit on failed sign-ins (stops trying many teachers in a row) ----------

const MAX_FAILED_SIGN_INS_PER_IP = 30;
const FAILED_SIGN_IN_WINDOW_MS = 15 * 60_000;
const failedSignInsByIp = new Map<string, { count: number; expiresAt: number }>();

/** Client IP behind Railway's proxy: the LAST X-Forwarded-For entry is the one the proxy added (earlier ones can be faked). */
export function getClientIp(headers: Record<string, string | undefined>, fallback?: string) {
	return headers['x-forwarded-for']?.split(',').at(-1)?.trim() || fallback || 'unknown';
}
export function assertIpAllowed(ip: string) {
	const entry = failedSignInsByIp.get(ip);
	if (entry && entry.expiresAt > Date.now() && entry.count >= MAX_FAILED_SIGN_INS_PER_IP)
		throw new HttpError(429, 'พยายามเข้าสู่ระบบผิดหลายครั้งเกินไป ลองใหม่ภายหลัง');
}
export function recordFailedSignIn(ip: string) {
	const now = Date.now();
	if (failedSignInsByIp.size > 5000)
		for (const [entryIp, entry] of failedSignInsByIp) if (entry.expiresAt <= now) failedSignInsByIp.delete(entryIp);
	const entry = failedSignInsByIp.get(ip);
	if (!entry || entry.expiresAt <= now) failedSignInsByIp.set(ip, { count: 1, expiresAt: now + FAILED_SIGN_IN_WINDOW_MS });
	else entry.count++;
}
