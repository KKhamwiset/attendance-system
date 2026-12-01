import { Elysia, t } from 'elysia';
import { join, normalize, resolve, sep } from 'node:path';
import { prisma, toDate } from './db';
import { auth, HttpError, requireUser, requireAdmin, requireManage } from './auth';
import { teacherDto, classroomDto, sessionDto, fromStatus } from './mappers';
import { Prisma } from './generated/prisma/client';

const StatusT = t.Union([t.Literal('present'), t.Literal('late'), t.Literal('absent'), t.Literal('leave')]);
const DateT = t.String({ pattern: '^\\d{4}-\\d{2}-\\d{2}$' });
const classroomInclude = { homeroomTeachers: { select: { id: true } } } as const;

export const app = new Elysia({ prefix: '/api' })
	.onError(({ error, status }) => {
		if (error instanceof HttpError) return status(error.code, { message: error.message });
		if (error instanceof Prisma.PrismaClientKnownRequestError) {
			if (error.code === 'P2002') return status(409, { message: 'ข้อมูลซ้ำกับที่มีอยู่แล้ว (เช่น รหัส ชื่อห้อง หรืออีเมล)' });
			if (error.code === 'P2025') return status(404, { message: 'ไม่พบข้อมูล' });
		}
	})
	.use(auth)

	// ---------- auth ----------
	.post(
		'/auth/login',
		async ({ body, jwt }) => {
			const u = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
			if (!u || !(await Bun.password.verify(body.password, u.passwordHash)))
				throw new HttpError(401, 'อีเมลหรือรหัสผ่านไม่ถูกต้อง');
			return { token: await jwt.sign({ sub: u.id }) };
		},
		{ body: t.Object({ email: t.String(), password: t.String() }) }
	)
	.get('/auth/me', ({ user }) => requireUser(user))

	// ---------- public timetable ----------
	.get('/schedule', async ({ user }) => {
		const full = user?.role === 'ADMIN';
		const [teachers, classrooms, slots] = await Promise.all([
			prisma.teacher.findMany({ include: { user: { select: { email: true } } }, orderBy: { name: 'asc' } }),
			prisma.classroom.findMany({ include: classroomInclude, orderBy: { name: 'asc' } }),
			prisma.scheduleSlot.findMany()
		]);
		return {
			teachers: teachers.map((x) => teacherDto(x, full || x.id === user?.teacherId)),
			classrooms: classrooms.map(classroomDto),
			slots
		};
	})

	// ---------- students ----------
	.get(
		'/students',
		// Any teacher may take attendance in any room, so every signed-in user can read all rosters.
		async ({ user, query }) => {
			requireUser(user);
			return prisma.student.findMany({
				where: query.classroomId ? { classroomId: query.classroomId } : undefined,
				orderBy: [{ classroomId: 'asc' }, { number: 'asc' }]
			});
		},
		{ query: t.Object({ classroomId: t.Optional(t.String()) }) }
	)
	.post(
		'/students',
		async ({ user, body }) => {
			await requireManage(user, body.classroomId);
			return prisma.student.create({ data: body });
		},
		{
			body: t.Object({
				code: t.String({ minLength: 1 }),
				number: t.Integer({ minimum: 1 }),
				prefix: t.String(),
				firstName: t.String({ minLength: 1 }),
				lastName: t.String({ minLength: 1 }),
				classroomId: t.String()
			})
		}
	)
	.patch(
		'/students/:id',
		async ({ user, params, body }) => {
			const s = await prisma.student.findUniqueOrThrow({ where: { id: params.id } });
			await requireManage(user, s.classroomId);
			if (body.classroomId && body.classroomId !== s.classroomId) await requireManage(user, body.classroomId);
			return prisma.student.update({ where: { id: params.id }, data: body });
		},
		{
			body: t.Partial(
				t.Object({
					code: t.String({ minLength: 1 }),
					number: t.Integer({ minimum: 1 }),
					prefix: t.String(),
					firstName: t.String({ minLength: 1 }),
					lastName: t.String({ minLength: 1 }),
					classroomId: t.String()
				})
			)
		}
	)
	.delete('/students/:id', async ({ user, params }) => {
		const s = await prisma.student.findUniqueOrThrow({ where: { id: params.id } });
		await requireManage(user, s.classroomId);
		await prisma.student.delete({ where: { id: params.id } });
		return { ok: true };
	})

	// ---------- classrooms ----------
	.post(
		'/classrooms',
		async ({ user, body }) => {
			requireAdmin(user);
			const { homeroomTeacherIds, ...data } = body;
			const c = await prisma.classroom.create({
				data: { ...data, homeroomTeachers: { connect: homeroomTeacherIds.map((id) => ({ id })) } },
				include: classroomInclude
			});
			return classroomDto(c);
		},
		{
			body: t.Object({
				name: t.String({ minLength: 1 }),
				grade: t.Integer({ minimum: 1, maximum: 6 }),
				room: t.String({ minLength: 1 }),
				homeroomTeacherIds: t.Array(t.String())
			})
		}
	)
	.patch(
		'/classrooms/:id',
		async ({ user, params, body }) => {
			const u = await requireManage(user, params.id);
			const { homeroomTeacherIds, ...data } = body;
			if (homeroomTeacherIds && u.role !== 'ADMIN') throw new HttpError(403, 'เฉพาะผู้ดูแลระบบที่กำหนดครูประจำชั้นได้');
			const c = await prisma.classroom.update({
				where: { id: params.id },
				data: { ...data, ...(homeroomTeacherIds && { homeroomTeachers: { set: homeroomTeacherIds.map((id) => ({ id })) } }) },
				include: classroomInclude
			});
			return classroomDto(c);
		},
		{
			body: t.Object({
				name: t.Optional(t.String({ minLength: 1 })),
				grade: t.Optional(t.Integer({ minimum: 1, maximum: 6 })),
				room: t.Optional(t.String({ minLength: 1 })),
				homeroomTeacherIds: t.Optional(t.Array(t.String()))
			})
		}
	)
	.delete('/classrooms/:id', async ({ user, params }) => {
		requireAdmin(user);
		await prisma.classroom.delete({ where: { id: params.id } });
		return { ok: true };
	})

	// ---------- teachers (admin) ----------
	.post(
		'/teachers',
		async ({ user, body }) => {
			requireAdmin(user);
			const { email, password, homeroomClassroomIds, ...data } = body;
			const created = await prisma.teacher.create({
				data: {
					...data,
					user: { create: { email: email.toLowerCase(), role: 'TEACHER', passwordHash: await Bun.password.hash(password ?? crypto.randomUUID()) } },
					homerooms: { connect: homeroomClassroomIds.map((id) => ({ id })) }
				},
				include: { user: { select: { email: true } } }
			});
			return teacherDto(created, true);
		},
		{
			body: t.Object({
				name: t.String({ minLength: 1 }),
				email: t.String({ format: 'email' }),
				password: t.Optional(t.String({ minLength: 6 })),
				homeroomClassroomIds: t.Array(t.String())
			})
		}
	)
	.patch(
		'/teachers/:id',
		async ({ user, params, body }) => {
			requireAdmin(user);
			const { email, password, homeroomClassroomIds, ...data } = body;
			const updated = await prisma.teacher.update({
				where: { id: params.id },
				data: {
					...data,
					...((email || password) && {
						user: {
							update: {
								...(email && { email: email.toLowerCase() }),
								...(password && { passwordHash: await Bun.password.hash(password) })
							}
						}
					}),
					...(homeroomClassroomIds && { homerooms: { set: homeroomClassroomIds.map((id) => ({ id })) } })
				},
				include: { user: { select: { email: true } } }
			});
			return teacherDto(updated, true);
		},
		{
			body: t.Object({
				name: t.Optional(t.String({ minLength: 1 })),
				email: t.Optional(t.String({ format: 'email' })),
				password: t.Optional(t.String({ minLength: 6 })),
				homeroomClassroomIds: t.Optional(t.Array(t.String()))
			})
		}
	)
	.delete('/teachers/:id', async ({ user, params }) => {
		requireAdmin(user);
		const tch = await prisma.teacher.findUniqueOrThrow({ where: { id: params.id } });
		await prisma.user.delete({ where: { id: tch.userId } }); // cascades to Teacher; slots get teacherId = null
		return { ok: true };
	})

	// ---------- attendance (one session per classroom + date + period) ----------
	.get(
		'/attendance',
		async ({ user, query }) => {
			requireUser(user);
			const rows = await prisma.attendanceSession.findMany({
				where: { date: toDate(query.date) },
				include: { records: true, recordedBy: { include: { teacher: { select: { name: true } } } } }
			});
			return rows.map(sessionDto);
		},
		{ query: t.Object({ date: DateT }) }
	)
	.put(
		'/attendance',
		async ({ user, body }) => {
			const u = requireUser(user);
			const date = toDate(body.date);
			const weekday = date.getUTCDay();
			if (weekday === 0 || weekday === 6) throw new HttpError(400, 'วันที่เลือกไม่ใช่วันเรียน');
			const subjectCode = body.subjectCode.trim().toUpperCase();
			if (!subjectCode) throw new HttpError(400, 'กรุณากรอกรหัสวิชา');

			const ids = Object.keys(body.records);
			const valid = await prisma.student.count({ where: { id: { in: ids }, classroomId: body.classroomId } });
			if (valid !== ids.length) throw new HttpError(400, 'มีนักเรียนที่ไม่อยู่ในห้องนี้');

			const key = { classroomId_date_period: { classroomId: body.classroomId, date, period: body.period } };
			const session = await prisma.$transaction(async (tx) => {
				const s = await tx.attendanceSession.upsert({
					where: key,
					create: { classroomId: body.classroomId, date, period: body.period, subjectCode, recordedById: u.id },
					update: { subjectCode, recordedById: u.id }
				});
				for (const [studentId, status] of Object.entries(body.records))
					await tx.attendance.upsert({
						where: { sessionId_studentId: { sessionId: s.id, studentId } },
						create: { sessionId: s.id, studentId, status: fromStatus(status) },
						update: { status: fromStatus(status) }
					});
				return tx.attendanceSession.findUniqueOrThrow({
					where: { id: s.id },
					include: { records: true, recordedBy: { include: { teacher: { select: { name: true } } } } }
				});
			});
			return sessionDto(session);
		},
		{
			body: t.Object({
				classroomId: t.String(),
				date: DateT,
				period: t.Integer({ minimum: 1, maximum: 7 }),
				subjectCode: t.String({ maxLength: 20 }),
				records: t.Record(t.String(), StatusT)
			})
		}
	);

// In production (WEB_DIR set) the same server also serves the built SvelteKit SPA (web/build).
function withWeb(dir: string) {
	const root = resolve(dir);
	return new Elysia().use(app).get('/*', async ({ params, set }) => {
		const file = resolve(root, normalize(params['*'] || 'index.html'));
		if (file.startsWith(root + sep) && (await Bun.file(file).exists())) {
			if (file.includes(`${sep}_app${sep}immutable${sep}`)) set.headers['cache-control'] = 'public, max-age=31536000, immutable';
			return Bun.file(file);
		}
		if (params['*'].startsWith('api/')) return new Response('Not found', { status: 404 });
		return Bun.file(join(root, 'index.html'));
	});
}

if (import.meta.main) {
	const port = Number(process.env.PORT ?? 3000);
	(process.env.WEB_DIR ? withWeb(process.env.WEB_DIR) : app).listen(port);
	console.log(`API running at http://localhost:${port}/api`);
}

export type App = typeof app;
