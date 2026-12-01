import { Elysia, t } from 'elysia';
import { join, normalize, resolve, sep } from 'node:path';
import { prisma, toDate } from './db';
import {
	auth,
	HttpError,
	requireUser,
	requireAdmin,
	requireTeacher,
	requireManage,
	verifyTeacherPin,
	PIN_RE,
	PIN_MSG,
	TEACHER_TOKEN_EXP,
	ADMIN_TOKEN_EXP,
	clientIp,
	assertIpAllowed,
	recordIpFail
} from './auth';
import { teacherDto, classroomDto, sessionDto, fromStatus } from './mappers';
import { Prisma } from './generated/prisma/client';

const StatusT = t.Union([t.Literal('present'), t.Literal('late'), t.Literal('absent'), t.Literal('leave')]);
const DateT = t.String({ pattern: '^\\d{4}-\\d{2}-\\d{2}$' });
const classroomInclude = { homeroomTeachers: { select: { id: true } } } as const;
/** Subject codes are compared as typed but trimmed, without inner spaces, and with Latin letters upper-cased. */
const normCode = (s: string) => s.replace(/\s+/g, '').toUpperCase();
const sessionInclude ={ records: true, recordedBy: { select: { name: true } } } as const;

export const app = new Elysia({ prefix: '/api' })
	.onError(({ error, status }) => {
		if (error instanceof HttpError) return status(error.code, { message: error.message });
		if (error instanceof Prisma.PrismaClientKnownRequestError) {
			if (error.code === 'P2002') return status(409, { message: 'ข้อมูลซ้ำกับที่มีอยู่แล้ว (เช่น รหัสนักเรียน ชื่อห้อง หรือรหัสวิชาในระดับชั้นเดียวกัน)' });
			if (error.code === 'P2025') return status(404, { message: 'ไม่พบข้อมูล' });
		}
	})
	.use(auth)

	// ---------- auth ----------
	// Admin: email + password (7-day token).
	.post(
		'/auth/login',
		async ({ body, jwt, headers, server, request }) => {
			const ip = clientIp(headers, server?.requestIP(request)?.address);
			assertIpAllowed(ip);
			const u = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
			if (!u || u.role !== 'ADMIN' || !(await Bun.password.verify(body.password, u.passwordHash))) {
				recordIpFail(ip);
				throw new HttpError(401, 'อีเมลหรือรหัสผ่านไม่ถูกต้อง');
			}
			return { token: await jwt.sign({ sub: u.id, kind: 'admin', v: u.tokenVersion, exp: ADMIN_TOKEN_EXP }) };
		},
		{ body: t.Object({ email: t.String(), password: t.String() }) }
	)
	// Admin changes own password; every other admin session is signed out, this one gets a fresh token.
	.post(
		'/auth/password/change',
		async ({ user, body, jwt }) => {
			const a = requireAdmin(user);
			if (body.newPassword.length < 8) throw new HttpError(400, 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
			const u = await prisma.user.findUniqueOrThrow({ where: { id: a.id } });
			if (!(await Bun.password.verify(body.currentPassword, u.passwordHash))) throw new HttpError(401, 'รหัสผ่านเดิมไม่ถูกต้อง');
			if (await Bun.password.verify(body.newPassword, u.passwordHash)) throw new HttpError(400, 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม');
			const updated = await prisma.user.update({
				where: { id: u.id },
				data: { passwordHash: await Bun.password.hash(body.newPassword), tokenVersion: { increment: 1 } }
			});
			return { token: await jwt.sign({ sub: updated.id, kind: 'admin', v: updated.tokenVersion, exp: ADMIN_TOKEN_EXP }) };
		},
		{ body: t.Object({ currentPassword: t.String({ maxLength: 200 }), newPassword: t.String({ maxLength: 200 }) }) }
	)
	// Teacher: pick name + 4-digit PIN; the device then stays signed in for ~a term.
	.post(
		'/auth/pin',
		async ({ body, jwt, headers, server, request }) => {
			const ip = clientIp(headers, server?.requestIP(request)?.address);
			assertIpAllowed(ip);
			try {
				const t = await verifyTeacherPin(body.teacherId, body.pin);
				return { token: await jwt.sign({ sub: t.id, kind: 'teacher', v: t.tokenVersion, exp: TEACHER_TOKEN_EXP }) };
			} catch (e) {
				recordIpFail(ip);
				throw e;
			}
		},
		{ body: t.Object({ teacherId: t.String(), pin: t.String({ maxLength: 12 }) }) }
	)
	// Teacher changes their own PIN; other devices are signed out, this one gets a fresh token.
	.post(
		'/auth/pin/change',
		async ({ user, body, jwt }) => {
			const u = requireTeacher(user);
			if (!PIN_RE.test(body.newPin)) throw new HttpError(400, PIN_MSG);
			await verifyTeacherPin(u.teacherId, body.currentPin);
			const t = await prisma.teacher.update({
				where: { id: u.teacherId },
				data: { pinHash: await Bun.password.hash(body.newPin), tokenVersion: { increment: 1 } }
			});
			return { token: await jwt.sign({ sub: t.id, kind: 'teacher', v: t.tokenVersion, exp: TEACHER_TOKEN_EXP }) };
		},
		{ body: t.Object({ currentPin: t.String({ maxLength: 12 }), newPin: t.String({ maxLength: 12 }) }) }
	)
	.get('/auth/me', ({ user }) => requireUser(user))

	// ---------- public: teacher names (login picker) + classrooms ----------
	.get('/schedule', async ({ user }) => {
		const full = user?.role === 'ADMIN';
		const [teachers, classrooms, slots] = await Promise.all([
			prisma.teacher.findMany({ orderBy: { name: 'asc' } }),
			prisma.classroom.findMany({ include: classroomInclude, orderBy: { name: 'asc' } }),
			prisma.scheduleSlot.findMany()
		]);
		return {
			teachers: teachers.map((x) => teacherDto(x, full)),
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
	// The admin chooses each teacher's 4-digit PIN.
	.post(
		'/teachers',
		async ({ user, body }) => {
			requireAdmin(user);
			if (!PIN_RE.test(body.pin)) throw new HttpError(400, PIN_MSG);
			const created = await prisma.teacher.create({
				data: {
					name: body.name,
					pinHash: await Bun.password.hash(body.pin),
					homerooms: { connect: body.homeroomClassroomIds.map((id) => ({ id })) }
				}
			});
			return teacherDto(created, true);
		},
		{ body: t.Object({ name: t.String({ minLength: 1 }), pin: t.String({ maxLength: 12 }), homeroomClassroomIds: t.Array(t.String()) }) }
	)
	.patch(
		'/teachers/:id',
		async ({ user, params, body }) => {
			requireAdmin(user);
			const updated = await prisma.teacher.update({
				where: { id: params.id },
				data: {
					...(body.name && { name: body.name }),
					...(body.homeroomClassroomIds && { homerooms: { set: body.homeroomClassroomIds.map((id) => ({ id })) } })
				}
			});
			return teacherDto(updated, true);
		},
		{
			body: t.Object({
				name: t.Optional(t.String({ minLength: 1 })),
				homeroomClassroomIds: t.Optional(t.Array(t.String()))
			})
		}
	)
	// Admin sets a new PIN: clears any lockout and signs the teacher out of every device.
	.put(
		'/teachers/:id/pin',
		async ({ user, params, body }) => {
			requireAdmin(user);
			if (!PIN_RE.test(body.pin)) throw new HttpError(400, PIN_MSG);
			const t = await prisma.teacher.update({
				where: { id: params.id },
				data: { pinHash: await Bun.password.hash(body.pin), pinFailedCount: 0, pinLockedUntil: null, tokenVersion: { increment: 1 } }
			});
			return teacherDto(t, true);
		},
		{ body: t.Object({ pin: t.String({ maxLength: 12 }) }) }
	)
	.delete('/teachers/:id', async ({ user, params }) => {
		requireAdmin(user);
		await prisma.teacher.delete({ where: { id: params.id } }); // slots get teacherId = null, sessions recordedBy = null
		return { ok: true };
	})

	// ---------- subjects (per grade; admin edits, teachers get suggestions) ----------
	.get('/subjects', async ({ user }) => {
		requireUser(user);
		return prisma.subject.findMany({ orderBy: [{ grade: 'asc' }, { code: 'asc' }] });
	})
	.post(
		'/subjects',
		async ({ user, body }) => {
			requireAdmin(user);
			return prisma.subject.create({ data: { grade: body.grade, code: normCode(body.code), name: body.name.trim() } });
		},
		{ body: t.Object({ grade: t.Integer({ minimum: 1, maximum: 6 }), code: t.String({ minLength: 1, maxLength: 20 }), name: t.String({ minLength: 1 }) }) }
	)
	.patch(
		'/subjects/:id',
		async ({ user, params, body }) => {
			requireAdmin(user);
			return prisma.subject.update({
				where: { id: params.id },
				data: { ...(body.code && { code: normCode(body.code) }), ...(body.name && { name: body.name.trim() }) }
			});
		},
		{ body: t.Object({ code: t.Optional(t.String({ minLength: 1, maxLength: 20 })), name: t.Optional(t.String({ minLength: 1 })) }) }
	)
	.delete('/subjects/:id', async ({ user, params }) => {
		requireAdmin(user);
		await prisma.subject.delete({ where: { id: params.id } });
		return { ok: true };
	})

	// ---------- Excel import (admin). The browser parses the sheet; rows arrive already mapped. ----------
	// All-or-nothing: any invalid row -> 400 listing the rows, nothing written. Upserts, never deletes.
	.post(
		'/import/students',
		async ({ user, body }) => {
			requireAdmin(user);
			const rooms = new Set((await prisma.classroom.findMany({ select: { id: true } })).map((c) => c.id));
			const errors: string[] = [];
			const seen = new Map<string, number>();
			body.rows.forEach((r, i) => {
				const at = `แถว ${r.line ?? i + 1}`;
				if (!rooms.has(r.classroomId)) errors.push(`${at}: ไม่พบห้อง`);
				if (!r.code.trim() || !r.firstName.trim() || !r.lastName.trim()) errors.push(`${at}: ข้อมูลไม่ครบ`);
				const prev = seen.get(r.code.trim());
				if (prev !== undefined) errors.push(`${at}: รหัสนักเรียนซ้ำกับแถว ${prev}`);
				seen.set(r.code.trim(), r.line ?? i + 1);
			});
			if (errors.length) throw new HttpError(400, errors.slice(0, 20).join('\n'));

			const existing = new Set(
				(await prisma.student.findMany({ where: { code: { in: [...seen.keys()] } }, select: { code: true } })).map((s) => s.code)
			);
			await prisma.$transaction(
				async (tx) => {
					for (const r of body.rows) {
						const data = {
							classroomId: r.classroomId,
							number: r.number,
							prefix: r.prefix.trim(),
							firstName: r.firstName.trim(),
							lastName: r.lastName.trim()
						};
						await tx.student.upsert({ where: { code: r.code.trim() }, create: { code: r.code.trim(), ...data }, update: data });
					}
				},
				{ timeout: 60_000 }
			);
			const updated = body.rows.filter((r) => existing.has(r.code.trim())).length;
			return { created: body.rows.length - updated, updated };
		},
		{
			body: t.Object({
				rows: t.Array(
					t.Object({
						line: t.Optional(t.Integer()),
						classroomId: t.String(),
						number: t.Integer({ minimum: 1 }),
						code: t.String({ minLength: 1, maxLength: 30 }),
						prefix: t.String({ maxLength: 30 }),
						firstName: t.String({ minLength: 1, maxLength: 100 }),
						lastName: t.String({ minLength: 1, maxLength: 100 })
					}),
					{ minItems: 1, maxItems: 5000 }
				)
			})
		}
	)
	.post(
		'/import/subjects',
		async ({ user, body }) => {
			requireAdmin(user);
			const errors: string[] = [];
			const seen = new Map<string, number>();
			const rows = body.rows.map((r, i) => ({ ...r, code: normCode(r.code), name: r.name.trim(), line: r.line ?? i + 1 }));
			for (const r of rows) {
				if (!r.code || !r.name) errors.push(`แถว ${r.line}: ข้อมูลไม่ครบ`);
				const key = `${r.grade}|${r.code}`;
				const prev = seen.get(key);
				if (prev !== undefined) errors.push(`แถว ${r.line}: รหัสวิชาซ้ำกับแถว ${prev} ในระดับชั้นเดียวกัน`);
				seen.set(key, r.line);
			}
			if (errors.length) throw new HttpError(400, errors.slice(0, 20).join('\n'));

			const existing = new Set((await prisma.subject.findMany({ select: { grade: true, code: true } })).map((s) => `${s.grade}|${s.code}`));
			await prisma.$transaction(
				async (tx) => {
					for (const r of rows)
						await tx.subject.upsert({
							where: { grade_code: { grade: r.grade, code: r.code } },
							create: { grade: r.grade, code: r.code, name: r.name },
							update: { name: r.name }
						});
				},
				{ timeout: 60_000 }
			);
			const updated = rows.filter((r) => existing.has(`${r.grade}|${r.code}`)).length;
			return { created: rows.length - updated, updated };
		},
		{
			body: t.Object({
				rows: t.Array(
					t.Object({
						line: t.Optional(t.Integer()),
						grade: t.Integer({ minimum: 1, maximum: 6 }),
						code: t.String({ minLength: 1, maxLength: 20 }),
						name: t.String({ minLength: 1, maxLength: 200 })
					}),
					{ minItems: 1, maxItems: 5000 }
				)
			})
		}
	)

	// ---------- attendance (one session per classroom + date + period) ----------
	.get(
		'/attendance',
		async ({ user, query }) => {
			requireUser(user);
			const rows = await prisma.attendanceSession.findMany({
				where: { date: toDate(query.date) },
				include: sessionInclude
			});
			return rows.map(sessionDto);
		},
		{ query: t.Object({ date: DateT }) }
	)
	.put(
		'/attendance',
		async ({ user, body }) => {
			const u = requireTeacher(user);
			const date = toDate(body.date);
			const weekday = date.getUTCDay();
			if (weekday === 0 || weekday === 6) throw new HttpError(400, 'วันที่เลือกไม่ใช่วันเรียน');
			const subjectCode = normCode(body.subjectCode);
			if (!subjectCode) throw new HttpError(400, 'กรุณากรอกรหัสวิชา');

			const ids = Object.keys(body.records);
			const valid = await prisma.student.count({ where: { id: { in: ids }, classroomId: body.classroomId } });
			if (valid !== ids.length) throw new HttpError(400, 'มีนักเรียนที่ไม่อยู่ในห้องนี้');

			const key = { classroomId_date_period: { classroomId: body.classroomId, date, period: body.period } };
			const session = await prisma.$transaction(async (tx) => {
				const s = await tx.attendanceSession.upsert({
					where: key,
					create: { classroomId: body.classroomId, date, period: body.period, subjectCode, recordedById: u.teacherId },
					update: { subjectCode, recordedById: u.teacherId }
				});
				for (const [studentId, status] of Object.entries(body.records))
					await tx.attendance.upsert({
						where: { sessionId_studentId: { sessionId: s.id, studentId } },
						create: { sessionId: s.id, studentId, status: fromStatus(status) },
						update: { status: fromStatus(status) }
					});
				return tx.attendanceSession.findUniqueOrThrow({
					where: { id: s.id },
					include: sessionInclude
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
