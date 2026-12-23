import { Elysia } from 'elysia';
import { jwt } from '@elysiajs/jwt';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { prisma } from './db';
import { HttpError } from './errors';
import { studentFullName } from './format';

export interface AuthUser {
	id: string;
	role: 'ADMIN' | 'TEACHER' | 'STUDENT';
	teacherId: string | null;
	name: string;
	/** Admin login email; empty for teachers (PIN) and students (student code + เลขที่). */
	email: string;
	hasAvatar: boolean;
	/** Teachers only: their ฝ่าย (read fresh on every request, so a change by the admin applies at once). */
	departments?: ('ACADEMIC' | 'PERSONNEL' | 'BUDGET' | 'GENERAL')[];
	/** Teachers only: the ฝ่าย they head. */
	headOf?: ('ACADEMIC' | 'PERSONNEL' | 'BUDGET' | 'GENERAL')[];
	/** Students only: their room, nickname, and whether they replaced the default password. */
	classroomId?: string;
	nickname?: string | null;
	hasCustomPassword?: boolean;
}

export { HttpError };

const secret = process.env.JWT_SECRET;
if (!secret) {
	throw new Error('JWT_SECRET is not set (see .env.example)');
}

/** Token lifetimes: teachers' and students' devices stay signed in about a school term; admins sign in again weekly. */
export const TEACHER_TOKEN_EXPIRY = '180d';
export const STUDENT_TOKEN_EXPIRY = '180d';
export const ADMIN_TOKEN_EXPIRY = '7d';

// ---------- token signature ----------
// Each token carries `signature` = HMAC-SHA256(salt, stored PIN hash / password hash, or a student's code + เลขที่).
// Every request recomputes it from the current value, so changing a PIN/password (or a student's code or เลขที่)
// makes all older tokens stop matching.

/** Server-side salt for signatures (TOKEN_SIGNATURE_SALT, falling back to JWT_SECRET). */
const SIGNATURE_SALT = process.env.TOKEN_SIGNATURE_SALT || secret;

export const createSignature = (credentialHash: string) => createHmac('sha256', SIGNATURE_SALT).update(credentialHash).digest('hex');

function isSignatureValid(signature: unknown, credentialHash: string | null) {
	if (typeof signature !== 'string' || !credentialHash) {
		return false;
	}
	const expected = Buffer.from(createSignature(credentialHash), 'hex');
	const received = Buffer.from(signature, 'hex');
	return received.length === expected.length && timingSafeEqual(received, expected);
}

export type TokenRole = 'teacher' | 'admin' | 'student';

/** JWT claims: { sub, role, signature, time } — `time` is when the token was issued (ISO 8601, with timezone). */
export const createTokenClaims = (role: TokenRole, subjectId: string, credentialHash: string) => ({
	sub: subjectId,
	role,
	signature: createSignature(credentialHash),
	time: new Date().toISOString()
});

// ---------- students ----------
// Students sign in with their student code, and as password the code followed by เลขที่ (the school's choice:
// nothing to hand out or forget).
// Anyone who knows both can sign in as that student, so a student account only edits its own nickname and photo.

export const studentAccountSelect = {
	id: true,
	code: true,
	number: true,
	prefix: true,
	firstName: true,
	lastName: true,
	nickname: true,
	passwordHash: true,
	classroomId: true,
	avatarMimeType: true
} as const;

/** What a student's token signature is derived from: custom passwordHash if set, else code + เลขที่. */
export const studentCredential = (student: { code: string; number: number; passwordHash?: string | null }) =>
	student.passwordHash ? `student-pw:${student.passwordHash}` : `student:${student.code}:${student.number}`;

export const toStudentUser = (student: {
	id: string;
	prefix: string;
	firstName: string;
	lastName: string;
	nickname: string | null;
	passwordHash?: string | null;
	classroomId: string;
	avatarMimeType: string | null;
}): AuthUser => ({
	id: student.id,
	role: 'STUDENT',
	teacherId: null,
	name: studentFullName(student),
	email: '',
	hasAvatar: Boolean(student.avatarMimeType),
	classroomId: student.classroomId,
	nickname: student.nickname,
	hasCustomPassword: Boolean(student.passwordHash)
});

/** Adds `jwt` and the current `user` (or null) to every request context; the token's signature must match. */
export const auth = new Elysia({ name: 'auth' })
	.use(jwt({ name: 'jwt', secret, exp: ADMIN_TOKEN_EXPIRY }))
	.derive({ as: 'scoped' }, async ({ headers, jwt }) => {
		const token = headers.authorization?.replace(/^Bearer /, '');
		const claims = token ? await jwt.verify(token) : false;
		if (!claims || typeof claims.sub !== 'string') {
			return { user: null as AuthUser | null };
		}

		if (claims.role === 'teacher') {
			const teacher = await prisma.teacher.findUnique({
				where: { id: claims.sub },
				select: {
					id: true,
					name: true,
					pinHash: true,
					avatarMimeType: true,
					departments: { select: { department: true, isHead: true }, orderBy: { department: 'asc' } }
				}
			});
			const isValid = !!teacher && isSignatureValid(claims.signature, teacher.pinHash);
			return {
				user: isValid
					? ({
							id: teacher.id,
							role: 'TEACHER',
							teacherId: teacher.id,
							name: teacher.name,
							email: '',
							hasAvatar: Boolean(teacher.avatarMimeType),
							departments: teacher.departments.map((entry) => entry.department),
							headOf: teacher.departments.filter((entry) => entry.isHead).map((entry) => entry.department)
						} as AuthUser)
					: null
			};
		}
		if (claims.role === 'admin') {
			const admin = await prisma.user.findUnique({
				where: { id: claims.sub },
				select: { id: true, name: true, email: true, role: true, passwordHash: true, avatarMimeType: true }
			});
			const isValid = admin?.role === 'ADMIN' && isSignatureValid(claims.signature, admin.passwordHash);
			return {
				user: isValid
					? ({
							id: admin.id,
							role: 'ADMIN',
							teacherId: null,
							name: admin.name,
							email: admin.email,
							hasAvatar: Boolean(admin.avatarMimeType)
						} as AuthUser)
					: null
			};
		}
		if (claims.role === 'student') {
			const student = await prisma.student.findUnique({ where: { id: claims.sub }, select: studentAccountSelect });
			const isValid = !!student && isSignatureValid(claims.signature, studentCredential(student));
			return { user: isValid ? toStudentUser(student) : null };
		}
		return { user: null as AuthUser | null };
	});

/** Any signed-in account, students included: only for sign-in and own-profile routes. */
export function requireSignedIn(user: AuthUser | null): AuthUser {
	if (!user) {
		throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
	}
	return user;
}
/** Staff (admin or teacher). Students only reach their own profile, so every other route uses this. */
export function requireUser(user: AuthUser | null): AuthUser {
	const signedInUser = requireSignedIn(user);
	if (signedInUser.role === 'STUDENT') {
		throw new HttpError(403, 'เฉพาะครูหรือผู้ดูแลระบบ');
	}
	return signedInUser;
}
export function requireAdmin(user: AuthUser | null): AuthUser {
	const signedInUser = requireUser(user);
	if (signedInUser.role !== 'ADMIN') {
		throw new HttpError(403, 'เฉพาะผู้ดูแลระบบ');
	}
	return signedInUser;
}
export function requireTeacher(user: AuthUser | null): AuthUser & { teacherId: string } {
	const signedInUser = requireUser(user);
	if (!signedInUser.teacherId) {
		throw new HttpError(403, 'เฉพาะครู');
	}
	return signedInUser as AuthUser & { teacherId: string };
}

/** Admin, or a homeroom teacher of the classroom. */
export async function requireManage(user: AuthUser | null, classroomId: string) {
	const signedInUser = requireUser(user);
	if (signedInUser.role === 'ADMIN') {
		return signedInUser;
	}
	const isHomeroomTeacher = await prisma.classroom.count({
		where: { id: classroomId, homeroomTeachers: { some: { id: signedInUser.teacherId ?? '' } } }
	});
	if (!isHomeroomTeacher) {
		throw new HttpError(403, 'คุณไม่ใช่ครูที่ปรึกษาของห้องนี้');
	}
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
	if (!teacher) {
		throw new HttpError(401, 'ชื่อหรือ PIN ไม่ถูกต้อง');
	}
	if (!teacher.pinHash) {
		throw new HttpError(403, 'ยังไม่ได้ตั้ง PIN — กรุณาติดต่อผู้ดูแลระบบ');
	}
	if (teacher.pinLockedUntil && teacher.pinLockedUntil > new Date()) {
		const minutesLeft = Math.ceil((teacher.pinLockedUntil.getTime() - Date.now()) / 60_000);
		throw new HttpError(429, `ใส่ PIN ผิดหลายครั้ง ลองใหม่ในอีก ${minutesLeft} นาที`);
	}
	// Count the attempt before hashing, in one UPDATE, so parallel guesses can't all slip past the lock.
	const claimed = await prisma.teacher
		.update({
			where: { id: teacher.id, pinFailedCount: { lt: MAX_WRONG_PINS }, OR: [{ pinLockedUntil: null }, { pinLockedUntil: { lte: new Date() } }] },
			data: { pinFailedCount: { increment: 1 } },
			select: { pinFailedCount: true }
		})
		.catch((error) => {
			if (error?.code === 'P2025') {
				return null;
			} // no row matched: locked, or the last attempts are already in flight
			throw error;
		});
	if (!claimed) {
		throw new HttpError(429, 'ใส่ PIN ผิดหลายครั้ง ลองใหม่ภายหลัง');
	}
	if (await Bun.password.verify(pin, teacher.pinHash)) {
		await prisma.teacher.update({ where: { id: teacher.id }, data: { pinFailedCount: 0, pinLockedUntil: null } });
		return teacher;
	}
	const failedCount = claimed.pinFailedCount;
	const shouldLock = failedCount >= MAX_WRONG_PINS;
	if (shouldLock) {
		await prisma.teacher.update({ where: { id: teacher.id }, data: { pinFailedCount: 0, pinLockedUntil: new Date(Date.now() + PIN_LOCK_DURATION_MS) } });
	}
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
/** Students sign in from the school's network, often all behind one IP, so they get their own, larger allowance. */
const MAX_FAILED_STUDENT_SIGN_INS_PER_IP = 200;
export const studentIpKey = (ip: string) => `student:${ip}`;

export function assertIpAllowed(ip: string) {
	const entry = failedSignInsByIp.get(ip);
	const limit = ip.startsWith('student:') ? MAX_FAILED_STUDENT_SIGN_INS_PER_IP : MAX_FAILED_SIGN_INS_PER_IP;
	if (entry && entry.expiresAt > Date.now() && entry.count >= limit) {
		throw new HttpError(429, 'พยายามเข้าสู่ระบบผิดหลายครั้งเกินไป ลองใหม่ภายหลัง');
	}
}
export function recordFailedSignIn(ip: string) {
	const now = Date.now();
	if (failedSignInsByIp.size > 5000) {
		for (const [entryIp, entry] of failedSignInsByIp) if (entry.expiresAt <= now) {
			failedSignInsByIp.delete(entryIp);
		}
	}
	const entry = failedSignInsByIp.get(ip);
	if (!entry || entry.expiresAt <= now) {
		failedSignInsByIp.set(ip, { count: 1, expiresAt: now + FAILED_SIGN_IN_WINDOW_MS });
	} else {
		entry.count++;
	}
}
