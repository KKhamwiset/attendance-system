import { Elysia } from 'elysia';
import { beforeAll, describe, expect, test } from 'bun:test';
import { app } from '../src/index';
import { prisma } from '../src/shared/db';

type CallOptions = { token?: string; body?: unknown; form?: FormData };

async function call(method: string, path: string, { token, body, form }: CallOptions = {}) {
	const headers: Record<string, string> = {};
	if (token) headers.authorization = `Bearer ${token}`;
	if (body !== undefined) headers['content-type'] = 'application/json';
	const response = await app.handle(
		new Request(`http://localhost/api${path}`, { method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) })
	);
	const isJson = response.headers.get('content-type')?.includes('json');
	return { status: response.status, data: (isJson ? await response.json() : await response.text()) as any, headers: response.headers };
}

const MONDAY = '2026-11-30';
let adminToken: string;
let homeroomToken: string;
let otherTeacherToken: string;
let classroomId: string;
let studentIds: string[];

beforeAll(async () => {
	await prisma.user.create({ data: { email: 'admin@test.local', name: 'แอดมินทดสอบ', passwordHash: await Bun.password.hash('admin-password'), role: 'ADMIN' } });
	const pinHash = await Bun.password.hash('1234');
	const homeroomTeacher = await prisma.teacher.create({ data: { name: 'ครูประจำชั้น', pinHash } });
	const otherTeacher = await prisma.teacher.create({ data: { name: 'ครูวิชา', pinHash } });
	const classroom = await prisma.classroom.create({
		data: { name: 'ม.1/1', grade: 1, room: 'ห้อง 101', homeroomTeachers: { connect: [{ id: homeroomTeacher.id }] } }
	});
	classroomId = classroom.id;
	studentIds = [];
	for (const [index, firstName] of ['หนึ่ง', 'สอง', 'สาม'].entries()) {
		const student = await prisma.student.create({
			data: { code: `T00${index + 1}`, number: index + 1, prefix: 'ด.ช.', firstName, lastName: 'ทดสอบ', classroomId }
		});
		studentIds.push(student.id);
	}

	adminToken = (await call('POST', '/auth/login', { body: { email: 'admin@test.local', password: 'admin-password' } })).data.token;
	homeroomToken = (await call('POST', '/auth/pin', { body: { teacherId: homeroomTeacher.id, pin: '1234' } })).data.token;
	otherTeacherToken = (await call('POST', '/auth/pin', { body: { teacherId: otherTeacher.id, pin: '1234' } })).data.token;
	expect(adminToken && homeroomToken && otherTeacherToken).toBeTruthy();
});

const records = (statuses: string[]) => Object.fromEntries(studentIds.map((id, index) => [id, statuses[index]!]));
const saveAttendance = (token: string, period: number, statuses: string[], subjectCode = 'ค21101', date = MONDAY) =>
	call('PUT', '/attendance', { token, body: { classroomId, date, period, subjectCode, records: records(statuses) } });
const logsOf = (action: string) => prisma.auditLog.findMany({ where: { action }, orderBy: { createdAt: 'asc' } });

describe('readable errors', () => {
	test('a failed body check names the field in Thai', async () => {
		const response = await call('POST', '/auth/login', { body: { password: 'x' } });
		expect(response.status).toBe(400);
		expect(response.data).toEqual({ message: 'กรุณากรอกอีเมล' });
	});

	test('a date that does not exist is a 400 with the date, not a database error', async () => {
		for (const date of ['2026-02-31', '2026-13-01']) {
			const response = await call('GET', `/public/classrooms/${classroomId}?date=${date}`);
			expect(response.status).toBe(400);
			expect(response.data.message).toBe(`วันที่ไม่ถูกต้อง: ${date}`);
		}
	});

	test('report ranges are capped', async () => {
		const response = await call('GET', '/public/overview?from=2020-01-01&to=2026-01-01&date=2026-01-01');
		expect(response.status).toBe(400);
		expect(response.data.message).toContain('ไม่เกิน 366 วัน');
	});

	test('saving attendance for a room that no longer exists says so', async () => {
		const response = await call('PUT', '/attendance', {
			token: homeroomToken,
			body: { classroomId: 'missing-room', date: MONDAY, period: 1, subjectCode: 'X', records: {} }
		});
		expect(response.status).toBe(404);
		expect(response.data.message).toContain('ไม่พบห้องเรียนนี้');
	});

	test('an unexpected failure is a generic Thai 500 — its internal message never reaches the browser', async () => {
		const withFailingRoute = new Elysia().use(app).get('/api/boom', () => {
			throw new Error('SELECT * FROM "User" -- internal detail');
		});
		const originalConsoleError = console.error;
		console.error = () => {};
		try {
			const response = await withFailingRoute.handle(new Request('http://localhost/api/boom'));
			const text = await response.text();
			expect(response.status).toBe(500);
			expect(text).not.toContain('SELECT');
			expect(JSON.parse(text).message).toContain('เกิดข้อผิดพลาดในระบบ');
		} finally {
			console.error = originalConsoleError;
		}
	});

	test('without a token, student endpoints say 401 before looking anything up', async () => {
		for (const [method, path] of [
			['DELETE', '/students/missing-id'],
			['PATCH', '/students/missing-id'],
			['DELETE', '/students/missing-id/avatar']
		] as const) {
			const response = await call(method, path, method === 'PATCH' ? { body: { firstName: 'x' } } : {});
			expect(response.status).toBe(401);
		}
	});

	test('an unknown API path is a JSON 404', async () => {
		const response = await call('GET', '/nope');
		expect(response.status).toBe(404);
		expect(response.data.message).toBeString();
	});
});

describe('attendance audit log', () => {
	test('the first save is logged with counts and only the students who were not present', async () => {
		expect((await saveAttendance(otherTeacherToken, 1, ['present', 'absent', 'late'])).status).toBe(200);
		const [entry] = await logsOf('attendance.create');
		expect(entry!.actorName).toBe('ครูวิชา');
		expect(entry!.classroomId).toBe(classroomId);
		expect(entry!.summary).toContain('ม.1/1 คาบ 1');
		const details = entry!.details as any;
		expect(details.counts).toEqual({ present: 1, late: 1, absent: 1, leave: 0 });
		expect(details.notPresent.map((student: any) => student.status)).toEqual(['absent', 'late']);
	});

	test('a later edit records exactly who changed, from what to what', async () => {
		expect((await saveAttendance(homeroomToken, 1, ['present', 'present', 'late'])).status).toBe(200);
		const [entry] = await logsOf('attendance.update');
		expect(entry!.actorName).toBe('ครูประจำชั้น');
		expect((entry!.details as any).changes).toEqual([{ studentId: studentIds[1], name: 'ด.ช.สอง ทดสอบ', from: 'absent', to: 'present' }]);
	});

	test('saving the same thing again adds no entry; a subject change does', async () => {
		await saveAttendance(homeroomToken, 1, ['present', 'present', 'late']);
		expect(await logsOf('attendance.update')).toHaveLength(1);
		await saveAttendance(homeroomToken, 1, ['present', 'present', 'late'], 'ค21102');
		const entries = await logsOf('attendance.update');
		expect(entries).toHaveLength(2);
		expect(entries[1]!.summary).toContain('ค21101 → ค21102');
	});

	test('two first saves of the same period at once both succeed (no duplicate-row error)', async () => {
		// Several rounds, each on a fresh period, with several saves racing to create it.
		for (const period of [2, 3, 4, 5]) {
			const responses = await Promise.all(
				Array.from({ length: 6 }, (_, index) => saveAttendance(index % 2 ? homeroomToken : otherTeacherToken, period, ['present', 'late', 'absent']))
			);
			expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 200, 200, 200]);
			expect(await prisma.attendanceSession.count({ where: { classroomId, period } })).toBe(1);
		}
	});

	test('only the admin can read the log, filtered by category', async () => {
		expect((await call('GET', '/audit-logs', { token: homeroomToken })).status).toBe(403);
		const response = await call('GET', '/audit-logs?category=attendance', { token: adminToken });
		expect(response.status).toBe(200);
		expect(response.data.entries.length).toBeGreaterThan(0);
		expect(response.data.entries.every((entry: any) => entry.action.startsWith('attendance.'))).toBe(true);
		expect((await call('GET', '/audit-logs?category=bogus', { token: adminToken })).status).toBe(400);
	});
});

describe('deleting students keeps history safe', () => {
	test('a homeroom teacher cannot delete a student who has attendance records', async () => {
		const response = await call('DELETE', `/students/${studentIds[0]}`, { token: homeroomToken });
		expect(response.status).toBe(409);
		expect(response.data.message).toContain('มีประวัติการเช็คชื่อ');
	});

	test('the admin can, and the log keeps who it was and how many records went with them', async () => {
		const response = await call('DELETE', `/students/${studentIds[0]}`, { token: adminToken });
		expect(response.status).toBe(200);
		const [entry] = await logsOf('student.delete');
		expect(entry!.summary).toContain('ด.ช.หนึ่ง ทดสอบ');
		// Periods 1–5 were saved in the tests above.
		expect((entry!.details as any).deletedAttendanceRecords).toBe(5);
	});
});

describe('image uploads are checked by content', () => {
	const upload = (bytes: Uint8Array, type: string) => {
		const form = new FormData();
		form.append('file', new File([bytes], 'photo.png', { type }));
		return call('PUT', '/profile/avatar', { token: adminToken, form });
	};

	test('a file that only claims to be a PNG is refused', async () => {
		const response = await upload(new TextEncoder().encode('<html><script>alert(1)</script>'), 'image/png');
		expect(response.status).toBe(400);
		expect(response.data.message).toContain('ไม่ใช่รูปภาพ');
	});

	test('a real PNG is stored and served with the type found in its bytes', async () => {
		const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
		expect((await upload(png, 'image/jpeg')).status).toBe(200);
		const admin = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@test.local' } });
		const served = await call('GET', `/profile/avatar/admin/${admin.id}`);
		expect(served.headers.get('content-type')).toBe('image/png');
	});
});

describe('landing background', () => {
	const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
	const upload = (token: string) => {
		const form = new FormData();
		form.append('file', new File([png], 'bg.png', { type: 'image/png' }));
		return call('PUT', '/school/background', { token, form });
	};

	test('only the admin sets it; then it is served, flagged, logged, and can be removed', async () => {
		expect((await upload(homeroomToken)).status).toBe(403);
		expect((await call('GET', '/school')).data.hasBackground).toBe(false);
		expect((await upload(adminToken)).status).toBe(200);
		expect((await call('GET', '/school')).data).toMatchObject({ hasBackground: true, hasLogo: false });
		expect((await call('GET', '/school/background')).headers.get('content-type')).toBe('image/png');
		expect((await logsOf('school.update')).at(-1)?.summary).toBe('เปลี่ยนพื้นหลังหน้าแรก');
		expect((await call('DELETE', '/school/background', { token: adminToken })).status).toBe(200);
		expect((await call('GET', '/school/background')).status).toBe(404);
	});
});
