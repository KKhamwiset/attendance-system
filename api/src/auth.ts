import { Elysia } from 'elysia';
import { jwt } from '@elysiajs/jwt';
import { prisma } from './db';

export interface AuthUser {
	id: string;
	email: string;
	role: 'ADMIN' | 'TEACHER';
	teacherId: string | null;
	name: string;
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

/** Adds `jwt` and the current `user` (or null) to every request context. */
export const auth = new Elysia({ name: 'auth' })
	.use(jwt({ name: 'jwt', secret, exp: '7d' }))
	.derive({ as: 'scoped' }, async ({ headers, jwt }) => {
		const token = headers.authorization?.replace(/^Bearer /, '');
		const payload = token ? await jwt.verify(token) : false;
		if (!payload || typeof payload.sub !== 'string') return { user: null as AuthUser | null };
		const u = await prisma.user.findUnique({ where: { id: payload.sub }, include: { teacher: true } });
		const user: AuthUser | null = u
			? { id: u.id, email: u.email, role: u.role, teacherId: u.teacher?.id ?? null, name: u.teacher?.name ?? 'ผู้ดูแลระบบ' }
			: null;
		return { user };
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

/** Classroom ids a teacher may see students/attendance for: homerooms + classes they teach. */
export async function visibleClassroomIds(u: AuthUser): Promise<string[] | 'all'> {
	if (u.role === 'ADMIN') return 'all';
	const rows = await prisma.classroom.findMany({
		where: {
			OR: [{ homeroomTeachers: { some: { id: u.teacherId ?? '' } } }, { slots: { some: { teacherId: u.teacherId ?? '' } } }]
		},
		select: { id: true }
	});
	return rows.map((r) => r.id);
}
