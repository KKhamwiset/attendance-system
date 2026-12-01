import { Elysia, t } from 'elysia';
import { join, normalize, resolve, sep } from 'node:path';
import { prisma, toDbDate, toDateKey } from './db';
import {
	auth,
	HttpError,
	requireUser,
	requireAdmin,
	requireTeacher,
	requireManage,
	verifyTeacherPin,
	createTokenClaims,
	PIN_PATTERN,
	PIN_FORMAT_MESSAGE,
	TEACHER_TOKEN_EXPIRY,
	ADMIN_TOKEN_EXPIRY,
	getClientIp,
	assertIpAllowed,
	recordFailedSignIn
} from './auth';
import { toTeacherDto, toClassroomDto, toSessionDto, toDbStatus, toApiStatus } from './mappers';
import { Prisma } from './generated/prisma/client';

const StatusSchema = t.Union([t.Literal('present'), t.Literal('late'), t.Literal('absent'), t.Literal('leave')]);
const DateSchema = t.String({ pattern: '^\\d{4}-\\d{2}-\\d{2}$' });
/** 24-hour "HH:MM". */
const TimeSchema = t.String({ pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' });

/** Period number from the URL: a whole number 1–20. */
function parsePeriodNumber(value: string) {
	const number = Number(value);
	if (!Number.isInteger(number) || number < 1 || number > 20) throw new HttpError(400, 'เลขคาบต้องเป็น 1–20');
	return number;
}

/** Each period must start before it ends, and no two periods may overlap. */
function assertValidPeriods(periods: { number: number; start: string; end: string }[]) {
	const sorted = [...periods].sort((first, second) => first.start.localeCompare(second.start));
	for (const period of sorted)
		if (period.start >= period.end) throw new HttpError(400, `คาบ ${period.number}: เวลาเริ่มต้องก่อนเวลาสิ้นสุด`);
	for (let index = 1; index < sorted.length; index++)
		if (sorted[index]!.start < sorted[index - 1]!.end)
			throw new HttpError(400, `คาบ ${sorted[index]!.number} เวลาทับกับคาบ ${sorted[index - 1]!.number}`);
}
const classroomInclude = { homeroomTeachers: { select: { id: true } } } as const;
const sessionInclude = { records: true, recordedBy: { select: { name: true } } } as const;
/** Subject codes are stored without spaces and with Latin letters upper-cased. */
const normalizeSubjectCode = (code: string) => code.replace(/\s+/g, '').toUpperCase();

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
			const ip = getClientIp(headers, server?.requestIP(request)?.address);
			assertIpAllowed(ip);
			const admin = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
			if (!admin || admin.role !== 'ADMIN' || !(await Bun.password.verify(body.password, admin.passwordHash))) {
				recordFailedSignIn(ip);
				throw new HttpError(401, 'อีเมลหรือรหัสผ่านไม่ถูกต้อง');
			}
			return { token: await jwt.sign({ ...createTokenClaims('admin', admin.id, admin.passwordHash), exp: ADMIN_TOKEN_EXPIRY }) };
		},
		{ body: t.Object({ email: t.String(), password: t.String() }) }
	)
	// Admin changes own password; every other admin session is signed out, this one gets a fresh token.
	.post(
		'/auth/password/change',
		async ({ user, body, jwt }) => {
			const signedInAdmin = requireAdmin(user);
			if (body.newPassword.length < 8) throw new HttpError(400, 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
			const admin = await prisma.user.findUniqueOrThrow({ where: { id: signedInAdmin.id } });
			if (!(await Bun.password.verify(body.currentPassword, admin.passwordHash))) throw new HttpError(401, 'รหัสผ่านเดิมไม่ถูกต้อง');
			if (await Bun.password.verify(body.newPassword, admin.passwordHash)) throw new HttpError(400, 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม');
			const updatedAdmin = await prisma.user.update({
				where: { id: admin.id },
				data: { passwordHash: await Bun.password.hash(body.newPassword) }
			});
			// New password hash -> new signature: older admin tokens stop matching; this device gets a fresh token.
			return { token: await jwt.sign({ ...createTokenClaims('admin', updatedAdmin.id, updatedAdmin.passwordHash), exp: ADMIN_TOKEN_EXPIRY }) };
		},
		{ body: t.Object({ currentPassword: t.String({ maxLength: 200 }), newPassword: t.String({ maxLength: 200 }) }) }
	)
	// Teacher: pick name + 4-digit PIN; the device then stays signed in for about a term.
	.post(
		'/auth/pin',
		async ({ body, jwt, headers, server, request }) => {
			const ip = getClientIp(headers, server?.requestIP(request)?.address);
			assertIpAllowed(ip);
			try {
				const teacher = await verifyTeacherPin(body.teacherId, body.pin);
				return { token: await jwt.sign({ ...createTokenClaims('teacher', teacher.id, teacher.pinHash!), exp: TEACHER_TOKEN_EXPIRY }) };
			} catch (error) {
				recordFailedSignIn(ip);
				throw error;
			}
		},
		{ body: t.Object({ teacherId: t.String(), pin: t.String({ maxLength: 12 }) }) }
	)
	// Teacher changes their own PIN; other devices are signed out, this one gets a fresh token.
	.post(
		'/auth/pin/change',
		async ({ user, body, jwt }) => {
			const signedInTeacher = requireTeacher(user);
			if (!PIN_PATTERN.test(body.newPin)) throw new HttpError(400, PIN_FORMAT_MESSAGE);
			await verifyTeacherPin(signedInTeacher.teacherId, body.currentPin);
			const teacher = await prisma.teacher.update({
				where: { id: signedInTeacher.teacherId },
				data: { pinHash: await Bun.password.hash(body.newPin) }
			});
			// New PIN hash -> new signature: other devices' tokens stop matching; this device gets a fresh token.
			return { token: await jwt.sign({ ...createTokenClaims('teacher', teacher.id, teacher.pinHash!), exp: TEACHER_TOKEN_EXPIRY }) };
		},
		{ body: t.Object({ currentPin: t.String({ maxLength: 12 }), newPin: t.String({ maxLength: 12 }) }) }
	)
	.get('/auth/me', ({ user }) => requireUser(user))

	// ---------- public: teacher names (login picker) + classrooms ----------
	.get('/schedule', async ({ user }) => {
		const isAdmin = user?.role === 'ADMIN';
		const [teachers, classrooms, slots] = await Promise.all([
			prisma.teacher.findMany({ orderBy: { name: 'asc' } }),
			prisma.classroom.findMany({ include: classroomInclude, orderBy: { name: 'asc' } }),
			prisma.scheduleSlot.findMany()
		]);
		return {
			teachers: teachers.map((teacher) => toTeacherDto(teacher, isAdmin)),
			classrooms: classrooms.map(toClassroomDto),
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
			const student = await prisma.student.findUniqueOrThrow({ where: { id: params.id } });
			await requireManage(user, student.classroomId);
			if (body.classroomId && body.classroomId !== student.classroomId) await requireManage(user, body.classroomId);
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
		const student = await prisma.student.findUniqueOrThrow({ where: { id: params.id } });
		await requireManage(user, student.classroomId);
		await prisma.student.delete({ where: { id: params.id } });
		return { ok: true };
	})

	// ---------- classrooms ----------
	.post(
		'/classrooms',
		async ({ user, body }) => {
			requireAdmin(user);
			const { homeroomTeacherIds, ...classroomFields } = body;
			const classroom = await prisma.classroom.create({
				data: { ...classroomFields, homeroomTeachers: { connect: homeroomTeacherIds.map((id) => ({ id })) } },
				include: classroomInclude
			});
			return toClassroomDto(classroom);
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
			const signedInUser = await requireManage(user, params.id);
			const { homeroomTeacherIds, ...classroomFields } = body;
			if (homeroomTeacherIds && signedInUser.role !== 'ADMIN') throw new HttpError(403, 'เฉพาะผู้ดูแลระบบที่กำหนดครูประจำชั้นได้');
			const classroom = await prisma.classroom.update({
				where: { id: params.id },
				data: {
					...classroomFields,
					...(homeroomTeacherIds && { homeroomTeachers: { set: homeroomTeacherIds.map((id) => ({ id })) } })
				},
				include: classroomInclude
			});
			return toClassroomDto(classroom);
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
			if (!PIN_PATTERN.test(body.pin)) throw new HttpError(400, PIN_FORMAT_MESSAGE);
			const createdTeacher = await prisma.teacher.create({
				data: {
					name: body.name,
					pinHash: await Bun.password.hash(body.pin),
					homerooms: { connect: body.homeroomClassroomIds.map((id) => ({ id })) }
				}
			});
			return toTeacherDto(createdTeacher, true);
		},
		{ body: t.Object({ name: t.String({ minLength: 1 }), pin: t.String({ maxLength: 12 }), homeroomClassroomIds: t.Array(t.String()) }) }
	)
	.patch(
		'/teachers/:id',
		async ({ user, params, body }) => {
			requireAdmin(user);
			const updatedTeacher = await prisma.teacher.update({
				where: { id: params.id },
				data: {
					...(body.name && { name: body.name }),
					...(body.homeroomClassroomIds && { homerooms: { set: body.homeroomClassroomIds.map((id) => ({ id })) } })
				}
			});
			return toTeacherDto(updatedTeacher, true);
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
			if (!PIN_PATTERN.test(body.pin)) throw new HttpError(400, PIN_FORMAT_MESSAGE);
			const updatedTeacher = await prisma.teacher.update({
				where: { id: params.id },
				data: { pinHash: await Bun.password.hash(body.pin), pinFailedCount: 0, pinLockedUntil: null }
			});
			return toTeacherDto(updatedTeacher, true);
		},
		{ body: t.Object({ pin: t.String({ maxLength: 12 }) }) }
	)
	.delete('/teachers/:id', async ({ user, params }) => {
		requireAdmin(user);
		await prisma.teacher.delete({ where: { id: params.id } }); // slots get teacherId = null, sessions recordedBy = null
		return { ok: true };
	})

	// ---------- periods (public read; admin edits the school day's times) ----------
	.get('/periods', () => prisma.period.findMany({ orderBy: { number: 'asc' } }))
	.put(
		'/periods/:number',
		async ({ user, params, body }) => {
			requireAdmin(user);
			const number = parsePeriodNumber(params.number);
			const others = (await prisma.period.findMany()).filter((period) => period.number !== number);
			assertValidPeriods([...others, { number, start: body.start, end: body.end }]);
			return prisma.period.upsert({ where: { number }, create: { number, ...body }, update: body });
		},
		{ body: t.Object({ start: TimeSchema, end: TimeSchema }) }
	)
	.delete('/periods/:number', async ({ user, params }) => {
		requireAdmin(user);
		await prisma.period.delete({ where: { number: parsePeriodNumber(params.number) } });
		return { ok: true };
	})
	.post(
		'/import/periods',
		async ({ user, body }) => {
			requireAdmin(user);
			const existingNumbers = new Set((await prisma.period.findMany({ select: { number: true } })).map((period) => period.number));
			// The imported rows replace the times of those periods; periods not in the file keep theirs.
			const imported = new Map(body.rows.map((row) => [row.number, row]));
			const merged = [...(await prisma.period.findMany()).filter((period) => !imported.has(period.number)), ...imported.values()];
			assertValidPeriods(merged);
			await prisma.$transaction(
				body.rows.map((row) =>
					prisma.period.upsert({
						where: { number: row.number },
						create: { number: row.number, start: row.start, end: row.end },
						update: { start: row.start, end: row.end }
					})
				)
			);
			const updatedCount = body.rows.filter((row) => existingNumbers.has(row.number)).length;
			return { created: body.rows.length - updatedCount, updated: updatedCount };
		},
		{
			body: t.Object({
				rows: t.Array(t.Object({ line: t.Optional(t.Integer()), number: t.Integer({ minimum: 1, maximum: 20 }), start: TimeSchema, end: TimeSchema }), {
					minItems: 1,
					maxItems: 20
				})
			})
		}
	)

	// ---------- subjects (per grade; admin edits, teachers get suggestions) ----------
	.get('/subjects', async ({ user }) => {
		requireUser(user);
		return prisma.subject.findMany({ orderBy: [{ grade: 'asc' }, { code: 'asc' }] });
	})
	.post(
		'/subjects',
		async ({ user, body }) => {
			requireAdmin(user);
			return prisma.subject.create({ data: { grade: body.grade, code: normalizeSubjectCode(body.code), name: body.name.trim() } });
		},
		{ body: t.Object({ grade: t.Integer({ minimum: 1, maximum: 6 }), code: t.String({ minLength: 1, maxLength: 20 }), name: t.String({ minLength: 1 }) }) }
	)
	.patch(
		'/subjects/:id',
		async ({ user, params, body }) => {
			requireAdmin(user);
			return prisma.subject.update({
				where: { id: params.id },
				data: { ...(body.code && { code: normalizeSubjectCode(body.code) }), ...(body.name && { name: body.name.trim() }) }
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
			const classroomIds = new Set((await prisma.classroom.findMany({ select: { id: true } })).map((classroom) => classroom.id));
			const errors: string[] = [];
			const lineByCode = new Map<string, number>();
			body.rows.forEach((row, index) => {
				const line = row.line ?? index + 1;
				const rowLabel = `แถว ${line}`;
				if (!classroomIds.has(row.classroomId)) errors.push(`${rowLabel}: ไม่พบห้อง`);
				if (!row.code.trim() || !row.firstName.trim() || !row.lastName.trim()) errors.push(`${rowLabel}: ข้อมูลไม่ครบ`);
				const firstLine = lineByCode.get(row.code.trim());
				if (firstLine !== undefined) errors.push(`${rowLabel}: รหัสนักเรียนซ้ำกับแถว ${firstLine}`);
				lineByCode.set(row.code.trim(), line);
			});
			if (errors.length) throw new HttpError(400, errors.slice(0, 20).join('\n'));

			const existingCodes = new Set(
				(await prisma.student.findMany({ where: { code: { in: [...lineByCode.keys()] } }, select: { code: true } })).map(
					(student) => student.code
				)
			);
			await prisma.$transaction(
				async (transaction) => {
					for (const row of body.rows) {
						const studentFields = {
							classroomId: row.classroomId,
							number: row.number,
							prefix: row.prefix.trim(),
							firstName: row.firstName.trim(),
							lastName: row.lastName.trim()
						};
						await transaction.student.upsert({
							where: { code: row.code.trim() },
							create: { code: row.code.trim(), ...studentFields },
							update: studentFields
						});
					}
				},
				{ timeout: 60_000 }
			);
			const updatedCount = body.rows.filter((row) => existingCodes.has(row.code.trim())).length;
			return { created: body.rows.length - updatedCount, updated: updatedCount };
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
			const lineByKey = new Map<string, number>();
			const rows = body.rows.map((row, index) => ({
				...row,
				code: normalizeSubjectCode(row.code),
				name: row.name.trim(),
				line: row.line ?? index + 1
			}));
			for (const row of rows) {
				if (!row.code || !row.name) errors.push(`แถว ${row.line}: ข้อมูลไม่ครบ`);
				const gradeAndCode = `${row.grade}|${row.code}`;
				const firstLine = lineByKey.get(gradeAndCode);
				if (firstLine !== undefined) errors.push(`แถว ${row.line}: รหัสวิชาซ้ำกับแถว ${firstLine} ในระดับชั้นเดียวกัน`);
				lineByKey.set(gradeAndCode, row.line);
			}
			if (errors.length) throw new HttpError(400, errors.slice(0, 20).join('\n'));

			const existingKeys = new Set(
				(await prisma.subject.findMany({ select: { grade: true, code: true } })).map((subject) => `${subject.grade}|${subject.code}`)
			);
			await prisma.$transaction(
				async (transaction) => {
					for (const row of rows)
						await transaction.subject.upsert({
							where: { grade_code: { grade: row.grade, code: row.code } },
							create: { grade: row.grade, code: row.code, name: row.name },
							update: { name: row.name }
						});
				},
				{ timeout: 60_000 }
			);
			const updatedCount = rows.filter((row) => existingKeys.has(`${row.grade}|${row.code}`)).length;
			return { created: rows.length - updatedCount, updated: updatedCount };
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

	// ---------- public reports (no sign-in): search + student / classroom attendance ----------
	.get(
		'/public/search',
		async ({ query }) => {
			const searchText = query.q.trim();
			if (!searchText) return { students: [], classrooms: [] };
			// Every word must match the student's first name, last name, or code ("สมชาย ใจดี" matches both names).
			const words = searchText.split(/\s+/).slice(0, 4);
			const roomSearch = searchText.replace(/\s+/g, '').replace(/^ม\.?/, '');
			const [students, classrooms] = await Promise.all([
				prisma.student.findMany({
					where: {
						AND: words.map((word) => ({
							OR: [
								{ firstName: { contains: word, mode: 'insensitive' as const } },
								{ lastName: { contains: word, mode: 'insensitive' as const } },
								{ code: { contains: word, mode: 'insensitive' as const } }
							]
						}))
					},
					include: { classroom: { select: { name: true } } },
					orderBy: [{ classroomId: 'asc' }, { number: 'asc' }],
					take: 30
				}),
				prisma.classroom.findMany({ where: { name: { contains: roomSearch } }, orderBy: { name: 'asc' }, take: 20 })
			]);
			return {
				students: students.map(({ classroom, ...student }) => ({ ...student, classroomName: classroom.name })),
				classrooms: classrooms.map((classroom) => ({ id: classroom.id, name: classroom.name, room: classroom.room }))
			};
		},
		{ query: t.Object({ q: t.String({ maxLength: 100 }) }) }
	)
	// Whole-school picture for the home page: status counts per room per day over a range (the browser rolls them up
	// by room / grade / school), plus which room-periods were checked on `date`.
	.get(
		'/public/overview',
		async ({ query }) => {
			const from = toDbDate(query.from);
			const to = toDbDate(query.to);
			const [statusRows, sessionRows, checkedOnDate] = await Promise.all([
				prisma.$queryRaw<{ classroomId: string; date: Date; status: string; count: bigint }[]>`
					SELECT s."classroomId", s."date", a."status", COUNT(*) AS "count"
					FROM "Attendance" a JOIN "AttendanceSession" s ON s."id" = a."sessionId"
					WHERE s."date" BETWEEN ${from} AND ${to}
					GROUP BY s."classroomId", s."date", a."status"`,
				prisma.$queryRaw<{ classroomId: string; date: Date; count: bigint }[]>`
					SELECT "classroomId", "date", COUNT(*) AS "count" FROM "AttendanceSession"
					WHERE "date" BETWEEN ${from} AND ${to}
					GROUP BY "classroomId", "date"`,
				prisma.attendanceSession.findMany({
					where: { date: toDbDate(query.date) },
					select: { classroomId: true, period: true, subjectCode: true, recordedBy: { select: { name: true } } }
				})
			]);
			return {
				statusCounts: statusRows.map((row) => ({
					classroomId: row.classroomId,
					date: toDateKey(row.date),
					status: toApiStatus(row.status as Parameters<typeof toApiStatus>[0]),
					count: Number(row.count)
				})),
				checkedPeriodCounts: sessionRows.map((row) => ({ classroomId: row.classroomId, date: toDateKey(row.date), count: Number(row.count) })),
				checkedOnDate: checkedOnDate.map((session) => ({
					classroomId: session.classroomId,
					period: session.period,
					subjectCode: session.subjectCode,
					recordedBy: session.recordedBy?.name ?? null
				}))
			};
		},
		{ query: t.Object({ from: DateSchema, to: DateSchema, date: DateSchema }) }
	)
	.get(
		'/public/students/:id',
		async ({ params, query }) => {
			const student = await prisma.student.findUniqueOrThrow({
				where: { id: params.id },
				include: { classroom: { select: { id: true, name: true, room: true } } }
			});
			const attendance = await prisma.attendance.findMany({
				where: { studentId: student.id, session: { date: { gte: toDbDate(query.from), lte: toDbDate(query.to) } } },
				include: { session: { select: { date: true, period: true, subjectCode: true } } },
				orderBy: [{ session: { date: 'desc' } }, { session: { period: 'asc' } }]
			});
			const { classroom, ...studentFields } = student;
			return {
				student: { ...studentFields, classroom },
				records: attendance.map((record) => ({
					date: toDateKey(record.session.date),
					period: record.session.period,
					subjectCode: record.session.subjectCode,
					status: toApiStatus(record.status)
				}))
			};
		},
		{ query: t.Object({ from: DateSchema, to: DateSchema }) }
	)
	.get(
		'/public/classrooms/:id',
		async ({ params, query }) => {
			const classroom = await prisma.classroom.findUniqueOrThrow({ where: { id: params.id } });
			const [students, sessions] = await Promise.all([
				prisma.student.findMany({ where: { classroomId: classroom.id }, orderBy: { number: 'asc' } }),
				prisma.attendanceSession.findMany({
					where: { classroomId: classroom.id, date: toDbDate(query.date) },
					include: sessionInclude,
					orderBy: { period: 'asc' }
				})
			]);
			return {
				classroom: { id: classroom.id, name: classroom.name, room: classroom.room, grade: classroom.grade },
				students,
				sessions: sessions.map(toSessionDto)
			};
		},
		{ query: t.Object({ date: DateSchema }) }
	)

	// ---------- attendance (one session per classroom + date + period) ----------
	.get(
		'/attendance',
		async ({ user, query }) => {
			requireUser(user);
			const sessions = await prisma.attendanceSession.findMany({
				where: { date: toDbDate(query.date) },
				include: sessionInclude
			});
			return sessions.map(toSessionDto);
		},
		{ query: t.Object({ date: DateSchema }) }
	)
	.put(
		'/attendance',
		async ({ user, body }) => {
			const signedInTeacher = requireTeacher(user);
			const date = toDbDate(body.date);
			const weekday = date.getUTCDay();
			if (weekday === 0 || weekday === 6) throw new HttpError(400, 'วันที่เลือกไม่ใช่วันเรียน');
			const subjectCode = normalizeSubjectCode(body.subjectCode);
			if (!subjectCode) throw new HttpError(400, 'กรุณากรอกรหัสวิชา');
			if (!(await prisma.period.count({ where: { number: body.period } }))) throw new HttpError(400, `ไม่มีคาบ ${body.period} ในตารางเวลา`);

			const studentIds = Object.keys(body.records);
			const studentsInRoom = await prisma.student.count({ where: { id: { in: studentIds }, classroomId: body.classroomId } });
			if (studentsInRoom !== studentIds.length) throw new HttpError(400, 'มีนักเรียนที่ไม่อยู่ในห้องนี้');

			const sessionKey = { classroomId_date_period: { classroomId: body.classroomId, date, period: body.period } };
			const savedSession = await prisma.$transaction(async (transaction) => {
				const session = await transaction.attendanceSession.upsert({
					where: sessionKey,
					create: { classroomId: body.classroomId, date, period: body.period, subjectCode, recordedById: signedInTeacher.teacherId },
					update: { subjectCode, recordedById: signedInTeacher.teacherId }
				});
				for (const [studentId, status] of Object.entries(body.records))
					await transaction.attendance.upsert({
						where: { sessionId_studentId: { sessionId: session.id, studentId } },
						create: { sessionId: session.id, studentId, status: toDbStatus(status) },
						update: { status: toDbStatus(status) }
					});
				return transaction.attendanceSession.findUniqueOrThrow({
					where: { id: session.id },
					include: sessionInclude
				});
			});
			return toSessionDto(savedSession);
		},
		{
			body: t.Object({
				classroomId: t.String(),
				date: DateSchema,
				period: t.Integer({ minimum: 1, maximum: 20 }),
				subjectCode: t.String({ maxLength: 20 }),
				records: t.Record(t.String(), StatusSchema)
			})
		}
	);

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
