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

/** Token lifetimes: teachers' devices stay signed in about a school term; admins re-login weekly. */
export const TEACHER_TOKEN_EXP = '180d';
export const ADMIN_TOKEN_EXP = '7d';

/**
 * Adds `jwt` and the current `user` (or null) to every request context.
 * Teacher tokens: { sub: teacherId, kind: 'teacher', v: tokenVersion } — rejected once the
 * teacher's tokenVersion moves on (PIN reset/change). Admin tokens: { sub: userId, kind: 'admin', v } — same idea,
 * bumped on password change.
 */
export const auth = new Elysia({ name: 'auth' })
	.use(jwt({ name: 'jwt', secret, exp: ADMIN_TOKEN_EXP }))
	.derive({ as: 'scoped' }, async ({ headers, jwt }) => {
		const token = headers.authorization?.replace(/^Bearer /, '');
		const payload = token ? await jwt.verify(token) : false;
		if (!payload || typeof payload.sub !== 'string') return { user: null as AuthUser | null };

		if (payload.kind === 'teacher') {
			const t = await prisma.teacher.findUnique({ where: { id: payload.sub } });
			const ok = t && t.pinHash && payload.v === t.tokenVersion;
			return { user: ok ? ({ id: t.id, role: 'TEACHER', teacherId: t.id, name: t.name, email: '' } as AuthUser) : null };
		}
		const u = await prisma.user.findUnique({ where: { id: payload.sub } });
		// Tokens from before versioning carry no `v`: treat as 0 so they stay valid until the first password change.
		const ok = u?.role === 'ADMIN' && (payload.v ?? 0) === u.tokenVersion;
		return { user: ok ? ({ id: u.id, role: 'ADMIN', teacherId: null, name: 'ผู้ดูแลระบบ', email: u.email } as AuthUser) : null };
	});

export function requireUser(user: AuthUser | null): AuthUser {
	if (!user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
	return user;
}
export function requireAdmin(user: AuthUser | null): AuthUser {
	const u = requireUser(user);
	if (u.role !== 'ADMIN') throw new HttpError(403, 'เฉพาะผู้ดูแลระบบ');
	return u;
}
export function requireTeacher(user: AuthUser | null): AuthUser & { teacherId: string } {
	const u = requireUser(user);
	if (!u.teacherId) throw new HttpError(403, 'เฉพาะครู');
	return u as AuthUser & { teacherId: string };
}

/** Admin, or a homeroom teacher of the classroom. */
export async function requireManage(user: AuthUser | null, classroomId: string) {
	const u = requireUser(user);
	if (u.role === 'ADMIN') return u;
	const ok = await prisma.classroom.count({
		where: { id: classroomId, homeroomTeachers: { some: { id: u.teacherId ?? '' } } }
	});
	if (!ok) throw new HttpError(403, 'คุณไม่ใช่ครูประจำชั้นของห้องนี้');
	return u;
}

// ---------- PIN ----------

export const PIN_RE = /^\d{6}$/;
const MAX_WRONG_PINS = 5;
const PIN_LOCK_MS = 15 * 60_000;

/** Random 6-digit PIN (shown to the admin once, stored only as a hash). */
export function newPin() {
	const n = crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000;
	return String(n).padStart(6, '0');
}

/**
 * Check a teacher's PIN with lockout: 5 wrong in a row locks that teacher for 15 minutes.
 * Returns the teacher on success, throws HttpError otherwise.
 */
export async function verifyTeacherPin(teacherId: string, pin: string) {
	const t = await prisma.teacher.findUnique({ where: { id: teacherId } });
	if (!t) throw new HttpError(401, 'ชื่อหรือ PIN ไม่ถูกต้อง');
	if (!t.pinHash) throw new HttpError(403, 'ยังไม่ได้ตั้ง PIN — กรุณาติดต่อผู้ดูแลระบบ');
	if (t.pinLockedUntil && t.pinLockedUntil > new Date()) {
		const min = Math.ceil((t.pinLockedUntil.getTime() - Date.now()) / 60_000);
		throw new HttpError(429, `ใส่ PIN ผิดหลายครั้ง ลองใหม่ในอีก ${min} นาที`);
	}
	if (await Bun.password.verify(pin, t.pinHash)) {
		if (t.pinFailedCount || t.pinLockedUntil) await prisma.teacher.update({ where: { id: t.id }, data: { pinFailedCount: 0, pinLockedUntil: null } });
		return t;
	}
	const fails = t.pinFailedCount + 1;
	const lock = fails >= MAX_WRONG_PINS;
	await prisma.teacher.update({
		where: { id: t.id },
		data: lock ? { pinFailedCount: 0, pinLockedUntil: new Date(Date.now() + PIN_LOCK_MS) } : { pinFailedCount: fails }
	});
	throw new HttpError(
		lock ? 429 : 401,
		lock ? 'ใส่ PIN ผิด 5 ครั้ง ล็อกไว้ 15 นาที' : `PIN ไม่ถูกต้อง (เหลืออีก ${MAX_WRONG_PINS - fails} ครั้ง)`
	);
}

// ---------- per-IP limit on failed sign-ins (stops trying many teachers in a row) ----------

const IP_MAX_FAILS = 30;
const IP_WINDOW_MS = 15 * 60_000;
const ipFails = new Map<string, { n: number; until: number }>();

/** Client IP behind Railway's proxy: the LAST X-Forwarded-For entry is the one the proxy added (earlier ones can be faked). */
export function clientIp(headers: Record<string, string | undefined>, fallback?: string) {
	return headers['x-forwarded-for']?.split(',').at(-1)?.trim() || fallback || 'unknown';
}
export function assertIpAllowed(ip: string) {
	const e = ipFails.get(ip);
	if (e && e.until > Date.now() && e.n >= IP_MAX_FAILS) throw new HttpError(429, 'พยายามเข้าสู่ระบบผิดหลายครั้งเกินไป ลองใหม่ภายหลัง');
}
export function recordIpFail(ip: string) {
	const now = Date.now();
	if (ipFails.size > 5000) for (const [k, v] of ipFails) if (v.until <= now) ipFails.delete(k);
	const e = ipFails.get(ip);
	if (!e || e.until <= now) ipFails.set(ip, { n: 1, until: now + IP_WINDOW_MS });
	else e.n++;
}
