import { Elysia } from 'elysia';
import { afterAll, beforeAll, describe, expect, setSystemTime, test } from 'bun:test';
import { createHmac } from 'node:crypto';
import { app } from '../src/index';
import { prisma } from '../src/shared/db';
import { getObject } from '../src/shared/object-storage';
import { LineService } from '../src/modules/line/service';
import { resetDatabase } from './reset';

type CallOptions = { token?: string; body?: unknown; form?: FormData };

async function call(method: string, path: string, { token, body, form }: CallOptions = {}) {
	const headers: Record<string, string> = {};
	if (token) {
		headers.authorization = `Bearer ${token}`;
	}
	if (body !== undefined) {
		headers['content-type'] = 'application/json';
	}
	const response = await app.handle(
		new Request(`http://localhost/api${path}`, { method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) })
	);
	const isJson = response.headers.get('content-type')?.includes('json');
	return { status: response.status, data: (isJson ? await response.json() : await response.text()) as any, headers: response.headers };
}

/** The text a reader gets by copying out of a PDF, read with PyMuPDF from the PDF venv. */
function copiedText(pdf: ArrayBuffer) {
	const script = 'import sys, pymupdf; doc = pymupdf.open(stream=sys.stdin.buffer.read()); sys.stdout.write("".join(page.get_text() for page in doc))';
	const proc = Bun.spawnSync([process.env.PDF_PYTHON ?? '/opt/pdf/bin/python', '-c', script], { stdin: new Blob([pdf]) });
	if (proc.exitCode !== 0) {
		throw new Error(proc.stderr.toString());
	}
	return proc.stdout.toString();
}

const MONDAY = '2026-11-30';
let adminToken: string;
let homeroomToken: string;
let otherTeacherToken: string;
let classroomId: string;
let studentIds: string[];

// start from an empty database whatever ran before this file
beforeAll(resetDatabase);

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

	test('first saves of the school name at once still leave one school row', async () => {
		await prisma.school.deleteMany();
		const responses = await Promise.all(
			['ก', 'ข', 'ค', 'ง', 'จ'].map((letter) => call('PUT', '/school', { token: adminToken, body: { name: `โรงเรียน${letter}` } }))
		);
		expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 200, 200]);
		expect(await prisma.school.count()).toBe(1);
	});
});

describe('Excel imports write in bulk', () => {
	const student = (code: string, number: number, firstName: string) => ({ code, number, prefix: 'ด.ญ.', firstName, lastName: 'นำเข้า' });

	test('classrooms: new rooms, new teachers, new students and moved students in one go', async () => {
		const response = await call('POST', '/import/classrooms', {
			token: adminToken,
			body: {
				classrooms: [
					// T002 already exists in ม.1/1: it moves to the new room with its new name and number
					{ name: 'ม.2/1', grade: 2, room: 'ห้อง 201', teacherNames: ['นายครูใหม่ นำเข้า'], students: [student('T002', 9, 'ย้ายมา'), student('T100', 1, 'ใหม่หนึ่ง')] },
					{ name: 'ม.1/1', grade: 1, students: [student('T101', 4, 'ใหม่สอง')] }
				],
				skipped: ['แถว 7: ไม่มีรหัส']
			}
		});
		expect(response.status).toBe(200);
		expect(response.data).toEqual({ classroomsCreated: 1, classroomsUpdated: 1, teachersCreated: 1, created: 2, updated: 1 });

		const moved = await prisma.student.findUniqueOrThrow({ where: { code: 'T002' }, include: { classroom: true } });
		expect(moved).toMatchObject({ number: 9, firstName: 'ย้ายมา', prefix: 'ด.ญ.', lastName: 'นำเข้า' });
		expect(moved.classroom.name).toBe('ม.2/1');
		expect((await prisma.student.findUniqueOrThrow({ where: { code: 'T101' }, include: { classroom: true } })).classroom.name).toBe('ม.1/1');
		// T003 was not in the file: untouched
		expect((await prisma.student.findUniqueOrThrow({ where: { code: 'T003' } })).firstName).toBe('สาม');
		expect((await logsOf('import.classrooms')).at(-1)?.summary).toContain('ข้าม 1');
	});

	test('subjects: new ones are added, existing ones get the new name', async () => {
		const importSubjects = (rows: { grade: number; code: string; name: string }[]) => call('POST', '/import/subjects', { token: adminToken, body: { rows } });
		expect((await importSubjects([{ grade: 1, code: 'ท21101', name: 'ภาษาไทย' }])).data).toEqual({ created: 1, updated: 0 });
		const response = await importSubjects([
			{ grade: 1, code: 'ท21101', name: 'ภาษาไทย 1' },
			{ grade: 2, code: 'ท21101', name: 'ภาษาไทย ม.2' }
		]);
		expect(response.data).toEqual({ created: 1, updated: 1 });
		const subjects = await prisma.subject.findMany({ orderBy: { grade: 'asc' }, select: { grade: true, name: true } });
		expect(subjects).toEqual([
			{ grade: 1, name: 'ภาษาไทย 1' },
			{ grade: 2, name: 'ภาษาไทย ม.2' }
		]);
	});
});

describe('overview by week', () => {
	test('weekly buckets sit on Mondays and add up to the daily counts', async () => {
		const range = 'from=2026-11-01&to=2026-12-06&date=2026-12-02';
		const daily = (await call('GET', `/public/overview?${range}`)).data;
		const weekly = (await call('GET', `/public/overview?${range}&group=week`)).data;
		const total = (rows: { count: number }[]) => rows.reduce((sum, row) => sum + row.count, 0);
		expect(total(weekly.statusCounts)).toBeGreaterThan(0);
		expect(total(weekly.statusCounts)).toBe(total(daily.statusCounts));
		expect(total(weekly.checkedPeriodCounts)).toBe(total(daily.checkedPeriodCounts));
		expect(weekly.statusCounts.every((row: { date: string }) => new Date(`${row.date}T00:00:00Z`).getUTCDay() === 1)).toBe(true);
		expect((await call('GET', `/public/overview?${range}&group=month`)).status).toBe(400);
	});
});

describe('homeroom period', () => {
	test('allows saving homeroom (period 0) without a subject code and logs it as โฮมรูม', async () => {
		const periods = (await call('GET', '/periods')).data;
		expect(periods.some((period: { number: number }) => period.number === 0)).toBe(true);

		const remainingStudents = await prisma.student.findMany({ where: { classroomId }, select: { id: true } });
		const homeroomRecords = Object.fromEntries(remainingStudents.map((student) => [student.id, 'present']));
		const saved = await call('PUT', '/attendance', {
			token: homeroomToken,
			body: { classroomId, date: MONDAY, period: 0, subjectCode: '', records: homeroomRecords }
		});
		expect(saved.status).toBe(200);
		expect(saved.data.period).toBe(0);
		expect(saved.data.subjectCode).toBe('HOMEROOM');

		const latestCreateLog = (await logsOf('attendance.create')).at(-1);
		expect(latestCreateLog?.summary).toContain('ม.1/1 โฮมรูม');
		expect(latestCreateLog?.summary).not.toContain('วิชา HOMEROOM');
	});
});

describe('PDF reports', () => {
	test('an unknown student or room is a 404 before any PDF is made', async () => {
		expect((await call('GET', '/public/students/no-such-student/pdf?from=2026-12-01&to=2026-12-03')).status).toBe(404);
		expect((await call('GET', '/public/classrooms/no-such-room/survey?date=2026-12-01')).status).toBe(404);
		expect((await call('GET', '/public/classrooms/no-such-room/summary?from=2026-12-01&to=2026-12-03')).status).toBe(404);
	});

	test('a reversed range or a date that does not exist is a 400', async () => {
		const student = await prisma.student.findFirstOrThrow({ where: { classroomId } });
		expect((await call('GET', `/public/students/${student.id}/pdf?from=2026-12-03&to=2026-12-01`)).status).toBe(400);
		expect((await call('GET', `/public/classrooms/${classroomId}/summary?from=2026-12-03&to=2026-12-01`)).status).toBe(400);
		expect((await call('GET', `/public/classrooms/${classroomId}/pdf?date=2026-02-31`)).status).toBe(400);
	});

	// CI runs the tests inside the Docker "pdf" stage with REQUIRE_PDF=1: every template is rendered with the real fonts and read back.
	test('a good request is a PDF whose Thai text copies out intact, or a 503 in Thai where there is no WeasyPrint (Windows without Docker)', async () => {
		const student = await prisma.student.findFirstOrThrow({ where: { classroomId } });
		const paths = [
			`/classrooms/${classroomId}/pdf?date=${MONDAY}`,
			`/classrooms/${classroomId}/survey?date=${MONDAY}`,
			`/classrooms/${classroomId}/summary?from=${MONDAY}&to=${MONDAY}`,
			`/students/${student.id}/pdf?from=${MONDAY}&to=${MONDAY}`
		];
		for (const path of paths) {
			const response = await app.handle(new Request(`http://localhost/api/public${path}`));
			if (response.status === 503 && process.env.REQUIRE_PDF !== '1') {
				expect(((await response.json()) as { message: string }).message).toBe('ใช้งานส่วนนี้ได้เฉพาะบนเซิร์ฟเวอร์');
				continue;
			}
			expect(response.status).toBe(200);
			expect(response.headers.get('content-type')).toBe('application/pdf');
			const text = copiedText(await response.arrayBuffer());
			// Thai, ASCII and the few symbols the templates print; anything else is a glyph that copies out as junk
			expect(text.match(/[^฀-๿\x00-\x7f✓–— ]/gu) ?? []).toEqual([]);
			// every template prints a word with ำ (ประจำ, จำนวน, คำนำหน้า); it copies out as ํ + า
			expect(text).toContain('ํา');
		}
	});
});

describe('Room timetables', () => {
	const pdfForm = (content: string, name = 'timetable.pdf') => {
		const form = new FormData();
		form.append('file', new File([content], name, { type: 'application/pdf' }));
		return form;
	};

	test('only an admin uploads, and only a PDF', async () => {
		expect((await call('PUT', '/classrooms/timetables', { form: pdfForm('%PDF-1.4') })).status).toBe(401);
		expect((await call('PUT', '/classrooms/timetables', { token: homeroomToken, form: pdfForm('%PDF-1.4') })).status).toBe(403);
		const notPdf = await call('PUT', '/classrooms/timetables', { token: adminToken, form: pdfForm('hello', 'notes.txt') });
		expect(notPdf.status).toBe(400);
		expect(notPdf.data.message).toBe('ไฟล์นี้ไม่ใช่ PDF');
	});

	test('a room shows its stored timetable image, which never rides along in JSON', async () => {
		expect((await call('GET', `/public/classrooms/${classroomId}/timetable`)).status).toBe(404);
		expect((await call('GET', `/public/classrooms/${classroomId}?date=${MONDAY}`)).data.classroom.timetableUpdatedAt).toBeNull();

		const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
		await prisma.classroom.update({ where: { id: classroomId }, data: { timetable: png, timetableUpdatedAt: new Date() } });

		const image = await call('GET', `/public/classrooms/${classroomId}/timetable`);
		expect(image.status).toBe(200);
		expect(image.headers.get('content-type')).toBe('image/png');
		expect((await call('GET', `/public/classrooms/${classroomId}?date=${MONDAY}`)).data.classroom.timetableUpdatedAt).toBeString();
		// the client-wide omit keeps the bytes out of queries that do not ask for them
		expect('timetable' in (await prisma.classroom.findUniqueOrThrow({ where: { id: classroomId } }))).toBe(false);
	});

	test('only an admin deletes a room timetable, and the room list says it is gone', async () => {
		expect((await call('DELETE', `/classrooms/${classroomId}/timetable`, { token: homeroomToken })).status).toBe(403);
		expect((await call('DELETE', `/classrooms/${classroomId}/timetable`, { token: adminToken })).status).toBe(200);
		expect((await call('GET', `/public/classrooms/${classroomId}/timetable`)).status).toBe(404);
		const schedule = await call('GET', '/schedule');
		expect(schedule.data.classrooms.find((classroom: { id: string }) => classroom.id === classroomId).timetableUpdatedAt).toBeNull();
		expect((await call('DELETE', `/classrooms/${classroomId}/timetable`, { token: adminToken })).status).toBe(404);
	});
});

describe('attendance session photo', () => {
	const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

	test('teacher uploads a photo, only signed-in staff can fetch it, public report hides it, and it can be deleted', async () => {
		const remainingStudents = await prisma.student.findMany({ where: { classroomId }, select: { id: true } });
		const photoSession = await call('PUT', '/attendance', {
			token: homeroomToken,
			body: {
				classroomId,
				date: MONDAY,
				period: 6,
				subjectCode: 'ค21101',
				records: Object.fromEntries(remainingStudents.map((student) => [student.id, 'present']))
			}
		});
		expect(photoSession.status).toBe(200);
		const sessionId = photoSession.data.id as string;

		const form = new FormData();
		form.append('file', new File([png], 'class.png', { type: 'image/png' }));
		const uploaded = await call('PUT', `/attendance/${sessionId}/photo`, { token: homeroomToken, form });
		expect(uploaded.status).toBe(200);
		expect(uploaded.data.hasPhoto).toBe(true);

		// Unauthenticated request is refused
		expect((await call('GET', `/attendance/${sessionId}/photo`)).status).toBe(401);

		// Signed-in admin can fetch it
		const adminPhoto = await call('GET', `/attendance/${sessionId}/photo`, { token: adminToken });
		expect(adminPhoto.status).toBe(200);
		expect(adminPhoto.headers.get('content-type')).toBe('image/png');

		// Public classroom report does not expose hasPhoto
		const publicReport = await call('GET', `/public/classrooms/${classroomId}?date=${MONDAY}`);
		expect(publicReport.status).toBe(200);
		expect(publicReport.data.sessions.every((session: Record<string, unknown>) => !('hasPhoto' in session))).toBe(true);

		// Delete photo removes it cleanly
		const removed = await call('DELETE', `/attendance/${sessionId}/photo`, { token: adminToken });
		expect(removed.status).toBe(200);
		expect(removed.data.hasPhoto).toBe(false);
		expect((await call('GET', `/attendance/${sessionId}/photo`, { token: adminToken })).status).toBe(404);
	});

	test('deleting a classroom also deletes its session photos from storage', async () => {
		const room = await prisma.classroom.create({ data: { name: 'ม.6/9', grade: 6, room: 'ห้อง 699' } });
		const student = await prisma.student.create({
			data: { code: 'T699', number: 1, prefix: 'นาย', firstName: 'ลบ', lastName: 'ทดสอบ', classroomId: room.id }
		});
		const saved = await call('PUT', '/attendance', {
			token: otherTeacherToken,
			body: { classroomId: room.id, date: MONDAY, period: 1, subjectCode: 'ค21101', records: { [student.id]: 'present' } }
		});
		const form = new FormData();
		form.append('file', new File([png], 'class.png', { type: 'image/png' }));
		expect((await call('PUT', `/attendance/${saved.data.id}/photo`, { token: otherTeacherToken, form })).status).toBe(200);
		const { photoKey } = await prisma.attendanceSession.findUniqueOrThrow({ where: { id: saved.data.id }, select: { photoKey: true } });
		expect(await getObject(photoKey!)).not.toBeNull();

		expect((await call('DELETE', `/classrooms/${room.id}`, { token: adminToken })).status).toBe(200);
		expect(await getObject(photoKey!)).toBeNull();
	});
});

describe('teacher subjects', () => {
	test('an admin adds a teacher who is no homeroom teacher, with or without the subjects they teach', async () => {
		const [math, thai] = await Promise.all([
			prisma.subject.create({ data: { grade: 2, code: 'ค22101', name: 'คณิตศาสตร์' } }),
			prisma.subject.create({ data: { grade: 2, code: 'ท22101', name: 'ภาษาไทย' } })
		]);
		const plain = await call('POST', '/teachers', { token: adminToken, body: { name: 'นายไม่มีวิชา ทดสอบ', pin: '4321', homeroomClassroomIds: [] } });
		expect(plain.status).toBe(200);
		expect(plain.data.subjectIds).toEqual([]);

		const created = await call('POST', '/teachers', {
			token: adminToken,
			body: { name: 'นางสาวสอนเลข ทดสอบ', pin: '4321', homeroomClassroomIds: [], subjectIds: [math.id] }
		});
		expect(created.status).toBe(200);
		expect(created.data.subjectIds).toEqual([math.id]);
		expect((await logsOf('teacher.create')).at(-1)?.summary).toContain('สอน ค22101 (ม.2)');

		const updated = await call('PATCH', `/teachers/${created.data.id}`, { token: adminToken, body: { subjectIds: [thai.id] } });
		expect(updated.data.subjectIds).toEqual([thai.id]);
		expect((await logsOf('teacher.update')).at(-1)?.summary).toContain('วิชาที่สอน ค22101 (ม.2) → ท22101 (ม.2)');

		// the login picker is public: it gets names, not who teaches what
		const publicTeacher = (await call('GET', '/schedule')).data.teachers.find((teacher: { id: string }) => teacher.id === created.data.id);
		expect(publicTeacher.subjectIds).toBeUndefined();
		// deleting a subject just drops it from the teacher
		await prisma.subject.delete({ where: { id: thai.id } });
		expect((await prisma.teacher.findUniqueOrThrow({ where: { id: created.data.id }, select: { subjects: true } })).subjects).toEqual([]);
	});

	test('an admin imports teachers from Excel: new ones, existing ones by name without prefix, subjects by code', async () => {
		const science = await prisma.subject.create({ data: { grade: 3, code: 'ว23101', name: 'วิทยาศาสตร์' } });
		const existing = await prisma.teacher.create({ data: { name: 'สมศรี นำเข้าครู' } });
		const importTeachers = (rows: { line?: number; name: string; subjectCodes?: string[] }[]) =>
			call('POST', '/import/teachers', { token: adminToken, body: { rows } });

		// an unknown code or a repeated name writes nothing
		expect((await importTeachers([{ line: 2, name: 'นายใหม่ นำเข้าครู', subjectCodes: ['X99999'] }])).status).toBe(400);
		const duplicated = await importTeachers([{ line: 2, name: 'นายซ้ำ นำเข้าครู' }, { line: 3, name: 'ซ้ำ นำเข้าครู' }]);
		expect(duplicated.status).toBe(400);
		expect(duplicated.data.message).toContain('แถว 3: ชื่อครูซ้ำกับแถว 2');
		expect(await prisma.teacher.count({ where: { name: { contains: 'ซ้ำ' } } })).toBe(0);

		const imported = await importTeachers([
			{ line: 2, name: 'นายใหม่ นำเข้าครู', subjectCodes: ['ว 23101'] },
			{ line: 3, name: 'นางสมศรี นำเข้าครู' }
		]);
		expect(imported.status).toBe(200);
		expect(imported.data).toEqual({ created: 1, updated: 1 });
		const created = await prisma.teacher.findFirstOrThrow({ where: { name: 'นายใหม่ นำเข้าครู' }, select: { pinHash: true, subjects: { select: { id: true } } } });
		expect(created.pinHash).toBeNull();
		expect(created.subjects).toEqual([{ id: science.id }]);
		expect((await prisma.teacher.findUniqueOrThrow({ where: { id: existing.id } })).name).toBe('นางสมศรี นำเข้าครู');
		expect((await logsOf('import.teachers')).at(-1)?.summary).toBe('นำเข้าครูจาก Excel: เพิ่ม 1 · อัปเดต 1');
	});
});

describe('bulk teacher PINs', () => {
	test('an admin gives many teachers a random PIN at once; each works right away and the old one stops', async () => {
		const first = await prisma.teacher.create({ data: { name: 'นายหนึ่ง พินหมู่' } });
		const second = await prisma.teacher.create({
			data: { name: 'นางสองพิน พินหมู่', pinHash: await Bun.password.hash('2468'), pinFailedCount: 5, pinLockedUntil: new Date(Date.now() + 60_000) }
		});
		expect((await call('POST', '/teachers/pins', { token: homeroomToken, body: { teacherIds: [first.id] } })).status).toBe(403);
		expect((await call('POST', '/teachers/pins', { token: adminToken, body: { teacherIds: [first.id, 'no-such-teacher'] } })).status).toBe(404);
		expect((await prisma.teacher.findUniqueOrThrow({ where: { id: first.id } })).pinHash).toBeNull();

		const result = await call('POST', '/teachers/pins', { token: adminToken, body: { teacherIds: [first.id, second.id, first.id] } });
		expect(result.status).toBe(200);
		expect(result.data).toHaveLength(2);
		for (const entry of result.data as { teacher: { id: string; hasPin: boolean; locked: boolean }; pin: string }[]) {
			expect(entry.pin).toMatch(/^\d{4}$/);
			expect(entry.teacher.hasPin).toBe(true);
			expect(entry.teacher.locked).toBe(false);
			expect((await call('POST', '/auth/pin', { body: { teacherId: entry.teacher.id, pin: entry.pin } })).status).toBe(200);
		}
		const secondPin = result.data.find((entry: { teacher: { id: string } }) => entry.teacher.id === second.id).pin;
		if (secondPin !== '2468') {
			expect((await call('POST', '/auth/pin', { body: { teacherId: second.id, pin: '2468' } })).status).toBe(401);
		}
		expect((await logsOf('teacher.pin_reset')).at(-1)?.summary).toBe('ตั้ง PIN ใหม่ให้ครู 2 คนพร้อมกัน');
	});
});

describe('teacher departments (ฝ่าย)', () => {
	test('a teacher can be in several ฝ่าย, and one of them as หัวหน้าฝ่าย; changes are logged', async () => {
		const created = await call('POST', '/teachers', {
			token: adminToken,
			body: {
				name: 'นางสาวสองฝ่าย ทดสอบ',
				pin: '5678',
				homeroomClassroomIds: [],
				departments: [{ department: 'GENERAL' }, { department: 'ACADEMIC', isHead: true }]
			}
		});
		expect(created.status).toBe(200);
		expect(created.data.departments).toEqual([
			{ department: 'ACADEMIC', isHead: true },
			{ department: 'GENERAL', isHead: false }
		]);
		expect((await logsOf('teacher.create')).at(-1)?.summary).toContain('ฝ่าย บริหารงานวิชาการ (หัวหน้าฝ่าย), บริหารทั่วไป');

		const moved = await call('PATCH', `/teachers/${created.data.id}`, { token: adminToken, body: { departments: [{ department: 'BUDGET' }] } });
		expect(moved.data.departments).toEqual([{ department: 'BUDGET', isHead: false }]);
		expect((await logsOf('teacher.update')).at(-1)?.summary).toContain('ฝ่าย บริหารงานวิชาการ (หัวหน้าฝ่าย), บริหารทั่วไป → บริหารงานแผนและงบประมาณ');

		// leaving departments out of an edit keeps them
		const renamed = await call('PATCH', `/teachers/${created.data.id}`, { token: adminToken, body: { name: 'นางสาวสองฝ่าย แก้ชื่อ' } });
		expect(renamed.data.departments).toEqual([{ department: 'BUDGET', isHead: false }]);

		const cleared = await call('PATCH', `/teachers/${created.data.id}`, { token: adminToken, body: { departments: [] } });
		expect(cleared.data.departments).toEqual([]);
	});

	test('an unknown ฝ่าย is a Thai 400', async () => {
		const response = await call('POST', '/teachers', {
			token: adminToken,
			body: { name: 'นายผิดฝ่าย ทดสอบ', pin: '5678', homeroomClassroomIds: [], departments: [{ department: 'SPORTS' }] }
		});
		expect(response.status).toBe(400);
		expect(response.data.message).toContain('ฝ่าย');
	});

	test('only the admin sees ฝ่าย; the public login list does not', async () => {
		const publicList = await call('GET', '/schedule');
		expect(publicList.data.teachers.every((teacher: { departments?: unknown }) => teacher.departments === undefined)).toBe(true);
	});
});

describe('student accounts', () => {
	let studentId: string;

	test('a student signs in with their code, password = code + เลขที่, and reaches only their own profile', async () => {
		studentId = (
			await prisma.student.create({ data: { code: 'S900', number: 7, prefix: 'ด.ญ.', firstName: 'บัญชี', lastName: 'นักเรียน', classroomId } })
		).id;
		expect((await call('POST', '/auth/student', { body: { code: 'S900', password: 'S9008' } })).status).toBe(401);
		const token = (await call('POST', '/auth/student', { body: { code: 'S900', password: 'S90007' } })).data.token;
		const me = await call('GET', '/auth/me', { token });
		expect(me.data).toMatchObject({ id: studentId, role: 'STUDENT', name: 'ด.ญ.บัญชี นักเรียน', classroomId });

		expect((await call('GET', `/students?classroomId=${classroomId}`, { token })).status).toBe(403);
		expect((await call('GET', `/attendance?date=${MONDAY}`, { token })).status).toBe(403);
		expect((await call('PATCH', '/profile', { token, body: { name: 'ชื่อใหม่' } })).status).toBe(403);
		expect((await call('POST', '/auth/pin/change', { token, body: { currentPin: '7', newPin: '1234' } })).status).toBe(403);
		expect((await call('GET', `/profile/avatar/student/${studentIds[0]}`, { token })).status).toBe(403);
	});

	test('the nickname shows on the staff roster and in the log, never on the public report', async () => {
		const token = (await call('POST', '/auth/student', { body: { code: 'S900', password: 'S9007' } })).data.token;
		const renamed = await call('PATCH', '/profile/nickname', { token, body: { nickname: '  มะ  ปราง ' } });
		expect(renamed.data.nickname).toBe('มะ ปราง');
		expect((await logsOf('student.update')).at(-1)).toMatchObject({ actorRole: 'STUDENT', summary: 'ด.ญ.บัญชี นักเรียน เปลี่ยนชื่อเล่น – → มะ ปราง' });

		const roster = await call('GET', `/students?classroomId=${classroomId}`, { token: homeroomToken });
		expect(roster.data.find((student: { id: string }) => student.id === studentId).nickname).toBe('มะ ปราง');
		const publicReport = await call('GET', `/public/classrooms/${classroomId}?date=${MONDAY}`);
		expect(JSON.stringify(publicReport.data)).not.toContain('มะ ปราง');
	});

	test('changing the เลขที่ signs the student out of their devices', async () => {
		const token = (await call('POST', '/auth/student', { body: { code: 'S900', password: 'S9007' } })).data.token;
		expect((await call('PATCH', `/students/${studentId}`, { token: homeroomToken, body: { number: 8 } })).status).toBe(200);
		expect((await call('GET', '/auth/me', { token })).status).toBe(401);
		expect((await call('POST', '/auth/student', { body: { code: 'S900', password: 'S9008' } })).status).toBe(200);
	});
});

describe('LINE bot', () => {
	const SECRET = 'line-test-secret';
	const GROUP = 'C0123456789abcdef';
	const DAY = '2026-12-02';
	const sentToLine: { path: string; body: any }[] = [];
	const realFetch = globalThis.fetch;

	// LINE's servers are faked: every call is recorded, and the group summary answers with a name.
	beforeAll(() => {
		process.env.LINE_CHANNEL_SECRET = SECRET;
		process.env.LINE_CHANNEL_ACCESS_TOKEN = 'line-test-token';
		process.env.APP_URL = 'https://school.test/';
		globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
			const url = String(input);
			if (!url.startsWith('https://api.line.me/')) {
				return realFetch(input, init);
			}
			const path = url.replace('https://api.line.me/v2/bot', '');
			sentToLine.push({
				path,
				body: init?.body ? JSON.parse(String(init.body)) : null
			});
			if (path === '/info') {
				return Response.json({ basicId: '@123abcd', displayName: 'บอทโรงเรียน' });
			}
			return Response.json(path.endsWith('/summary') ? { groupId: GROUP, groupName: 'ผู้ปกครอง ม.1/1' } : {});
		}) as typeof fetch;
	});
	afterAll(() => {
		globalThis.fetch = realFetch;
		delete process.env.LINE_CHANNEL_SECRET;
		delete process.env.LINE_CHANNEL_ACCESS_TOKEN;
		delete process.env.APP_URL;
	});

	const webhook = (events: unknown[], secret = SECRET) => {
		const raw = JSON.stringify({ destination: 'U0', events });
		const signature = createHmac('sha256', secret).update(raw).digest('base64');
		return app.handle(
			new Request('http://localhost/api/line/webhook', {
				method: 'POST',
				headers: {
					'x-line-signature': signature,
					'content-type': 'application/json'
				},
				body: raw
			})
		);
	};
	const groupEvent = (type: string, extra: object = {}) => ({
		type,
		replyToken: `reply-${type}`,
		source: { type: 'group', groupId: GROUP },
		...extra
	});
	const groupText = (text: string) => groupEvent('message', { message: { type: 'text', text } });
	const lastReply = () => sentToLine.filter((call) => call.path === '/message/reply').at(-1)?.body;

	test('a request not signed with the channel secret is refused; the empty Verify call from the LINE console is accepted', async () => {
		expect((await webhook([], 'wrong-secret')).status).toBe(401);
		expect((await webhook([])).status).toBe(200);
	});

	test('staff see that the bot is on and its LINE ID, for the add-friend link', async () => {
		expect((await call('GET', '/line/status')).status).toBe(401);
		expect((await call('GET', '/line/status', { token: otherTeacherToken })).data).toEqual({
			enabled: true,
			bot: { basicId: '@123abcd', displayName: 'บอทโรงเรียน' }
		});
	});

	test('joining a group records it and explains how to bind it', async () => {
		expect((await webhook([groupEvent('join')])).status).toBe(200);
		expect(await prisma.lineGroup.findUnique({ where: { groupId: GROUP } })).toMatchObject({ classroomId: null });
		expect(lastReply().messages[0].text).toContain('สร้างรหัส');
		await webhook([groupText('สรุป')]);
		expect(lastReply().messages[0].text).toContain('ยังไม่ได้ผูก');
	});

	test('only the homeroom teacher or an admin makes a bind code; typing it in the group binds and logs it', async () => {
		expect(
			(
				await call('POST', '/line/bind-codes', {
					token: otherTeacherToken,
					body: { classroomId }
				})
			).status
		).toBe(403);
		const { code } = (
			await call('POST', '/line/bind-codes', {
				token: homeroomToken,
				body: { classroomId }
			})
		).data;
		expect(code).toMatch(/^[A-Z2-9]{6}$/);

		await webhook([groupText(`  ${code.toLowerCase()} `)]);
		expect(await prisma.lineGroup.findUnique({ where: { groupId: GROUP } })).toMatchObject({ classroomId, name: 'ผู้ปกครอง ม.1/1' });
		expect(lastReply().messages[0].text).toContain('ผูกกลุ่มนี้กับห้อง ม.1/1 แล้ว');
		expect((await logsOf('classroom.update')).at(-1)).toMatchObject({
			actorName: 'ครูประจำชั้น',
			summary: 'ผูกกลุ่ม LINE "ผู้ปกครอง ม.1/1" กับห้อง ม.1/1'
		});

		// one use only: typed again, it is just chat and gets no reply
		const replies = sentToLine.length;
		await webhook([groupText(code)]);
		expect(sentToLine.length).toBe(replies);

		const groups = await call('GET', `/line/groups?classroomId=${classroomId}`, { token: homeroomToken });
		expect(groups.data).toEqual([{ groupId: GROUP, name: 'ผู้ปกครอง ม.1/1', boundAt: expect.any(String) }]);
	});

	test('a code typed after its 10 minutes gets a reply saying so, and binds nothing', async () => {
		const { code } = (await call('POST', '/line/bind-codes', { token: homeroomToken, body: { classroomId } })).data;
		const boundAt = (await prisma.lineGroup.findUniqueOrThrow({ where: { groupId: GROUP } })).boundAt;
		setSystemTime(new Date(Date.now() + 11 * 60_000));
		try {
			await webhook([groupText(code)]);
		} finally {
			setSystemTime();
		}
		expect(lastReply().messages[0].text).toContain('รหัสนี้หมดอายุแล้ว');
		expect((await prisma.lineGroup.findUniqueOrThrow({ where: { groupId: GROUP } })).boundAt).toEqual(boundAt);
	});

	test('a day goes as a line of counts plus the daily letter as pictures LINE can fetch (the counts card where no PDF can be made)', async () => {
		// earlier tests removed and added students, so check whoever is in the room now
		const roster = await prisma.student.findMany({ where: { classroomId }, orderBy: { number: 'asc' }, select: { id: true } });
		const statuses = roster.map((_, index) => (['late', 'absent'] as const)[index] ?? 'present');
		const records = Object.fromEntries(roster.map((student, index) => [student.id, statuses[index]]));
		const body = { classroomId, date: DAY, period: 1, subjectCode: 'ค21101', records };
		expect((await call('PUT', '/attendance', { token: homeroomToken, body })).status).toBe(200);

		const messages = (await LineService.buildDayMessages(classroomId, DAY, { includeEmpty: false })) as any[];
		const counts = `คาบ 1: มา ${roster.length - 2} · สาย 1 · ขาด 1 · ลา 0`;
		if (messages[0].type === 'flex' && process.env.REQUIRE_PDF !== '1') {
			// no WeasyPrint here (Windows without Docker): the counts card, with no names
			expect(messages[0].altText).toBe(`สรุปการมาเรียน ม.1/1 2 ธ.ค. 2569 — ${counts}`);
			expect(messages[0].contents.footer.contents[0].action.uri).toBe(`https://school.test/report/room/${classroomId}?date=${DAY}`);
			expect(JSON.stringify(messages)).not.toContain('หนึ่ง');
		} else {
			expect(messages[0]).toEqual({ type: 'text', text: `สรุปการมาเรียน ม.1/1 2 ธ.ค. 2569\n${counts}` });
			expect(messages.length).toBeGreaterThan(1);
			for (const image of messages.slice(1)) {
				expect(image.type).toBe('image');
				expect(image.originalContentUrl).toStartWith(`https://school.test/api/public/classrooms/${classroomId}/report-image?date=${DAY}&v=`);
				// LINE fetches both itself: each a real PNG, the preview under LINE's 1 MB limit
				for (const [url, maxBytes] of [
					[image.originalContentUrl, 10_000_000],
					[image.previewImageUrl, 1_000_000]
				] as const) {
					const response = await app.handle(new Request(url.replace('https://school.test', 'http://localhost')));
					expect(response.headers.get('content-type')).toBe('image/png');
					const bytes = new Uint8Array(await response.arrayBuffer());
					expect(new TextDecoder().decode(bytes.slice(1, 4))).toBe('PNG');
					expect(bytes.length).toBeLessThan(maxBytes);
				}
			}
		}
		expect(await LineService.buildDayMessages(classroomId, '2026-12-03', { includeEmpty: false })).toBeNull();
	});

	test('the daily push goes only to bound groups whose room was checked that day', async () => {
		expect(await LineService.pushDailySummaries(DAY)).toEqual({ sent: 1 });
		expect(sentToLine.at(-1)).toMatchObject({
			path: '/message/push',
			body: { to: GROUP }
		});
		expect(await LineService.pushDailySummaries('2026-12-03')).toEqual({
			sent: 0
		});
	});

	test('unbinding needs the homeroom teacher; leaving the group forgets it', async () => {
		expect(
			(
				await call('DELETE', `/line/groups/${GROUP}`, {
					token: otherTeacherToken
				})
			).status
		).toBe(403);
		expect((await call('DELETE', `/line/groups/${GROUP}`, { token: adminToken })).status).toBe(200);
		expect(await prisma.lineGroup.findUnique({ where: { groupId: GROUP } })).toMatchObject({ classroomId: null, boundAt: null });
		await webhook([groupEvent('leave')]);
		expect(await prisma.lineGroup.findUnique({ where: { groupId: GROUP } })).toBeNull();
	});
});

describe('academic terms, school holidays, and promotion', () => {
	test('admin manages terms and holidays, and holidays block attendance saving', async () => {
		const createdTerm = await call('POST', '/calendar/terms', {
			token: adminToken,
			body: { year: 2569, semester: 2, startDate: '2026-11-01', endDate: '2027-03-31', isActive: true }
		});
		expect(createdTerm.status).toBe(200);
		expect(createdTerm.data.name).toBe('ภาคเรียนที่ 2/2569');
		expect(createdTerm.data.isActive).toBe(true);

		const holidayDate = '2026-12-07';
		const createdHoliday = await call('POST', '/calendar/holidays', {
			token: adminToken,
			body: { date: holidayDate, name: 'วันหยุดชดเชยวันพ่อแห่งชาติ' }
		});
		expect(createdHoliday.status).toBe(200);

		const remainingStudents = await prisma.student.findMany({ where: { classroomId, status: 'ACTIVE' }, select: { id: true } });
		const blockedSave = await call('PUT', '/attendance', {
			token: homeroomToken,
			body: {
				classroomId,
				date: holidayDate,
				period: 1,
				subjectCode: 'ค21101',
				records: Object.fromEntries(remainingStudents.map((student) => [student.id, 'present']))
			}
		});
		expect(blockedSave.status).toBe(400);
		expect(blockedSave.data.message).toContain('วันหยุดโรงเรียน');

		const calendar = (await call('GET', '/calendar')).data;
		expect(calendar.terms).toHaveLength(1);
		expect(calendar.holidays).toHaveLength(1);
	});

	test('promotion preview and execution moves ม.1->ม.2 and graduates ม.6 without losing history', async () => {
		const m6Room = await prisma.classroom.create({ data: { name: 'ม.6/1', grade: 6, room: 'ห้อง 601' } });
		const senior = await prisma.student.create({
			data: { code: 'G601', number: 1, prefix: 'นาย', firstName: 'จบ', lastName: 'มอหก', classroomId: m6Room.id }
		});

		const preview = await call('GET', '/calendar/promote/preview', { token: adminToken });
		expect(preview.status).toBe(200);
		expect(preview.data.graduatingCount).toBe(1);
		expect(preview.data.promotingCount).toBeGreaterThan(0);

		const promoted = await call('POST', '/calendar/promote', { token: adminToken, body: { academicYear: 2569 } });
		expect(promoted.status).toBe(200);
		expect(promoted.data.graduatedCount).toBe(1);
		expect(promoted.data.promotedCount).toBeGreaterThan(0);

		const updatedSenior = await prisma.student.findUniqueOrThrow({ where: { id: senior.id } });
		expect(updatedSenior.status).toBe('GRADUATED');
		expect(updatedSenior.graduatedYear).toBe(2569);

		// Active students list excludes graduated ม.6
		const activeStudents = (await call('GET', '/students', { token: adminToken })).data as { id: string }[];
		expect(activeStudents.some((student) => student.id === senior.id)).toBe(false);
	});
});

describe('backdate attendance and session notes', () => {
	test('saves homeroom/period notes for staff only and enforces teacher backdate limit', async () => {
		// by name: other test files (e.g. face.test.ts) add grade-2 rooms too, so "any grade-2 room" depends on file order
		const m2Room = await prisma.classroom.findFirstOrThrow({ where: { name: 'ม.2/1' } });
		const m2Students = await prisma.student.findMany({ where: { classroomId: m2Room.id, status: 'ACTIVE' }, select: { id: true } });
		const statusMap = Object.fromEntries(m2Students.map((student) => [student.id, 'present']));

		const saved = await call('PUT', '/attendance', {
			token: homeroomToken,
			body: {
				classroomId: m2Room.id,
				date: MONDAY,
				period: 0,
				subjectCode: '',
				note: 'นักเรียนแจ้งลากิจล่วงหน้า 1 คน',
				records: statusMap
			}
		});
		expect(saved.status).toBe(200);
		expect(saved.data.note).toBe('นักเรียนแจ้งลากิจล่วงหน้า 1 คน');

		// Public classroom report hides staff-only session notes
		const publicReport = await call('GET', `/public/classrooms/${m2Room.id}?date=${MONDAY}`);
		expect(publicReport.status).toBe(200);
		expect(publicReport.data.sessions.every((session: Record<string, unknown>) => !('note' in session))).toBe(true);

		// Enforce 14-day backdate limit
		process.env.MAX_BACKDATE_DAYS = '14';
		try {
			const tooOld = await call('PUT', '/attendance', {
				token: homeroomToken,
				body: { classroomId: m2Room.id, date: '2025-01-06', period: 1, subjectCode: 'ค22101', records: statusMap }
			});
			expect(tooOld.status).toBe(400);
			expect(tooOld.data.message).toContain('ย้อนหลังได้ไม่เกิน 14 วัน');

			const future = await call('PUT', '/attendance', {
				token: homeroomToken,
				body: { classroomId: m2Room.id, date: '2099-01-05', period: 1, subjectCode: 'ค22101', records: statusMap }
			});
			expect(future.status).toBe(400);
			expect(future.data.message).toContain('ล่วงหน้า');
		} finally {
			process.env.MAX_BACKDATE_DAYS = '0';
		}
	});
});

describe('at-risk (มส.) attendance report', () => {
	test('requires staff sign-in and flags students below 80% (risk) and 85% (warning) by subject', async () => {
		// by name: other test files (e.g. face.test.ts) add grade-2 rooms too, so "any grade-2 room" depends on file order
		const m2Room = await prisma.classroom.findFirstOrThrow({ where: { name: 'ม.2/1' } });
		const m2Students = await prisma.student.findMany({ where: { classroomId: m2Room.id, status: 'ACTIVE' }, orderBy: { number: 'asc' } });
		expect(m2Students.length).toBeGreaterThanOrEqual(2);
		const riskStudent = m2Students[0]!;
		const warningStudent = m2Students[1]!;

		// Ensure a 3rd student exists for 100% control
		const controlStudent = await prisma.student.create({
			data: {
				code: '99103',
				number: 99,
				prefix: 'เด็กชาย',
				firstName: 'มาครบ',
				lastName: 'ตลอด',
				classroomId: m2Room.id
			}
		});
		const allIds = [...m2Students.map((s) => s.id), controlStudent.id];

		// Save 6 subject sessions (period 1 across 6 weekdays) + 1 homeroom session (period 0) where riskStudent is absent
		const dates = ['2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09', '2026-10-12'];
		for (let i = 0; i < dates.length; i += 1) {
			const records: Record<string, 'present' | 'late' | 'absent' | 'leave'> = Object.fromEntries(allIds.map((id) => [id, 'present']));
			// riskStudent: absent 2 of 6 => 66.7% (< 80% risk)
			if (i < 2) {
				records[riskStudent.id] = 'absent';
			}
			// warningStudent: leave 1 of 6 => 83.3% (< 85% warning)
			if (i === 0) {
				records[warningStudent.id] = 'leave';
			}
			const res = await call('PUT', '/attendance', {
				token: homeroomToken,
				body: { classroomId: m2Room.id, date: dates[i], period: 1, subjectCode: 'ค22101', records }
			});
			expect(res.status).toBe(200);
		}

		// Homeroom absence must not appear as a subject code in at-risk subjects
		const homeroomRecords: Record<string, 'present' | 'absent'> = Object.fromEntries(allIds.map((id) => [id, 'present']));
		homeroomRecords[controlStudent.id] = 'absent';
		await call('PUT', '/attendance', {
			token: homeroomToken,
			body: { classroomId: m2Room.id, date: dates[0], period: 0, subjectCode: '', records: homeroomRecords }
		});

		// Unauthenticated rejected
		expect((await call('GET', '/reports/at-risk')).status).toBe(401);

		// Student rejected
		const studentLogin = await call('POST', '/auth/student', {
			body: { code: riskStudent.code, password: `${riskStudent.code}${riskStudent.number}` }
		});
		expect(studentLogin.status).toBe(200);
		expect((await call('GET', '/reports/at-risk', { token: studentLogin.data.token })).status).toBe(403);

		// A teacher outside ฝ่ายวิชาการ / ทั่วไป sees only the rooms they are homeroom teacher of (not ม.2/1 here)
		const reportUrl = `/reports/at-risk?from=2026-10-05&to=2026-10-12&classroomId=${m2Room.id}`;
		expect((await call('GET', reportUrl, { token: otherTeacherToken })).status).toBe(403);
		expect((await call('GET', reportUrl, { token: homeroomToken })).status).toBe(403);
		const homeroomTeacher = await prisma.teacher.findFirstOrThrow({ where: { name: 'ครูประจำชั้น' } });
		const ownRooms = await call('GET', '/reports/at-risk?from=2026-10-05&to=2026-10-12', { token: homeroomToken });
		expect(ownRooms.status).toBe(200);
		expect(ownRooms.data.students.every((entry: { student: { classroom: { id: string } } }) => entry.student.classroom.id !== m2Room.id)).toBe(true);

		// ฝ่ายวิชาการ sees the whole school (read fresh each request: no new sign-in needed)
		await prisma.teacherDepartment.create({ data: { teacherId: homeroomTeacher.id, department: 'ACADEMIC' } });
		const report = await call('GET', reportUrl, { token: homeroomToken });
		await prisma.teacherDepartment.deleteMany({ where: { teacherId: homeroomTeacher.id } });
		expect(report.status).toBe(200);
		expect((await call('GET', reportUrl, { token: adminToken })).status).toBe(200);
		expect(report.data.summary.totalRiskStudents).toBe(1);
		expect(report.data.summary.totalWarningStudents).toBe(1);
		expect(report.data.students).toHaveLength(2);

		const first = report.data.students[0];
		expect(first.student.id).toBe(riskStudent.id);
		expect(first.level).toBe('risk');
		expect(first.subjects[0].subjectCode).toBe('ค22101');
		expect(first.subjects[0].level).toBe('risk');
		expect(first.subjects[0].absent).toBe(2);

		const second = report.data.students[1];
		expect(second.student.id).toBe(warningStudent.id);
		expect(second.level).toBe('warning');
		expect(second.subjects[0].leave).toBe(1);

		// Control student (100% subject attendance, 1 homeroom absence) is NOT flagged
		expect(report.data.students.some((entry: { student: { id: string } }) => entry.student.id === controlStudent.id)).toBe(false);
	});
});

describe('online student leave requests', () => {
	test('student submits leave with R2 attachment, homeroom teacher approves, and date query finds approved leave', async () => {
		// by name: other test files (e.g. face.test.ts) add grade-2 rooms too, so "any grade-2 room" depends on file order
		const m2Room = await prisma.classroom.findFirstOrThrow({ where: { name: 'ม.2/1' } });
		const homeroomTeacher = await prisma.teacher.findFirstOrThrow({ where: { name: 'ครูประจำชั้น' } });
		await prisma.classroom.update({
			where: { id: m2Room.id },
			data: { homeroomTeachers: { connect: [{ id: homeroomTeacher.id }] } }
		});
		const m2Students = await prisma.student.findMany({ where: { classroomId: m2Room.id, status: 'ACTIVE' }, orderBy: { number: 'asc' } });
		const applicant = m2Students[0]!;
		const classmate = m2Students[1]!;

		const applicantToken = (
			await call('POST', '/auth/student', {
				body: { code: applicant.code, password: `${applicant.code}${applicant.number}` }
			})
		).data.token as string;
		const classmateToken = (
			await call('POST', '/auth/student', {
				body: { code: classmate.code, password: `${classmate.code}${classmate.number}` }
			})
		).data.token as string;

		// Student creates leave request
		const created = await call('POST', '/leaves', {
			token: applicantToken,
			body: {
				type: 'SICK',
				startDate: '2026-12-09',
				endDate: '2026-12-10',
				reason: 'ไข้หวัดใหญ่ มีใบรับรองแพทย์'
			}
		});
		expect(created.status).toBe(200);
		expect(created.data.status).toBe('PENDING');
		expect(created.data.hasAttachment).toBe(false);
		const leaveId = created.data.id as string;

		// Upload medical certificate PNG
		const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
		const uploadForm = new FormData();
		uploadForm.append('file', new File([pngBytes], 'cert.png', { type: 'image/png' }));
		const uploaded = await call('PUT', `/leaves/${leaveId}/attachment`, { token: applicantToken, form: uploadForm });
		expect(uploaded.status).toBe(200);
		expect(uploaded.data.hasAttachment).toBe(true);

		// Another student cannot see this leave or its attachment
		const classmateLeaves = await call('GET', '/leaves', { token: classmateToken });
		expect(classmateLeaves.status).toBe(200);
		expect(classmateLeaves.data.some((item: { id: string }) => item.id === leaveId)).toBe(false);
		expect((await call('GET', `/leaves/${leaveId}/attachment`, { token: classmateToken })).status).toBe(403);

		// Applicant and staff can view attachment
		expect((await call('GET', `/leaves/${leaveId}/attachment`, { token: applicantToken })).status).toBe(200);
		expect((await call('GET', `/leaves/${leaveId}/attachment`, { token: homeroomToken })).status).toBe(200);

		// Non-homeroom teacher cannot approve
		expect(
			(
				await call('PATCH', `/leaves/${leaveId}/review`, {
					token: otherTeacherToken,
					body: { status: 'APPROVED' }
				})
			).status
		).toBe(403);

		// Homeroom teacher approves
		const approved = await call('PATCH', `/leaves/${leaveId}/review`, {
			token: homeroomToken,
			body: { status: 'APPROVED', reviewNote: 'หายไวๆ นะ' }
		});
		expect(approved.status).toBe(200);
		expect(approved.data.status).toBe('APPROVED');
		expect(approved.data.reviewNote).toBe('หายไวๆ นะ');

		// Student cannot cancel after approval
		expect((await call('DELETE', `/leaves/${leaveId}`, { token: applicantToken })).status).toBe(403);

		// Attendance pre-fill query by date + status finds approved leave on both 2026-12-09 and 2026-12-10
		const forDay = await call('GET', `/leaves?classroomId=${m2Room.id}&date=2026-12-10&status=APPROVED`, { token: otherTeacherToken });
		expect(forDay.status).toBe(200);
		expect(forDay.data.some((item: { id: string; studentId: string }) => item.id === leaveId && item.studentId === applicant.id)).toBe(true);

		// Admin cleans up
		expect((await call('DELETE', `/leaves/${leaveId}`, { token: adminToken })).status).toBe(200);
		expect((await call('GET', `/leaves/${leaveId}/attachment`, { token: adminToken })).status).toBe(404);
	});
});

describe('student behavior points', () => {
	test('records merit/demerit points from 100 base, supports R2 evidence photos, and isolates student privacy', async () => {
		// by name: other test files (e.g. face.test.ts) add grade-2 rooms too, so "any grade-2 room" depends on file order
		const m2Room = await prisma.classroom.findFirstOrThrow({ where: { name: 'ม.2/1' } });
		const m2Students = await prisma.student.findMany({ where: { classroomId: m2Room.id, status: 'ACTIVE' }, orderBy: { number: 'asc' } });
		const target = m2Students[0]!;
		const classmate = m2Students[1]!;

		const targetToken = (
			await call('POST', '/auth/student', {
				body: { code: target.code, password: `${target.code}${target.number}` }
			})
		).data.token as string;
		const classmateToken = (
			await call('POST', '/auth/student', {
				body: { code: classmate.code, password: `${classmate.code}${classmate.number}` }
			})
		).data.token as string;

		// Students cannot create behavior records
		expect(
			(
				await call('POST', '/behavior', {
					token: targetToken,
					body: { studentId: target.id, date: '2026-12-08', points: 10, category: 'จิตอาสา', reason: 'เพิ่มเอง' }
				})
			).status
		).toBe(403);

		// Teacher deducts -10 points and uploads photo
		const deducted = await call('POST', '/behavior', {
			token: homeroomToken,
			body: { studentId: target.id, date: '2026-12-08', points: -10, category: 'การแต่งกาย', reason: 'ไม่ติดเข็มกลัดโรงเรียน', notifyLine: true }
		});
		expect(deducted.status).toBe(200);
		const recordId = deducted.data.id as string;

		const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
		const photoForm = new FormData();
		photoForm.append('file', new File([pngBytes], 'evidence.png', { type: 'image/png' }));
		const withPhoto = await call('PUT', `/behavior/${recordId}/photo`, { token: homeroomToken, form: photoForm });
		expect(withPhoto.status).toBe(200);
		expect(withPhoto.data.hasPhoto).toBe(true);

		// Teacher adds +5 merit points
		const added = await call('POST', '/behavior', {
			token: otherTeacherToken,
			body: { studentId: target.id, date: '2026-12-08', points: 5, category: 'จิตอาสา', reason: 'ช่วยครูขนหนังสือ' }
		});
		expect(added.status).toBe(200);

		// Target student sees own score (100 - 10 + 5 = 95) and own photo
		const studentView = await call('GET', '/behavior', { token: targetToken });
		expect(studentView.status).toBe(200);
		expect(studentView.data.summaries).toHaveLength(1);
		expect(studentView.data.summaries[0].currentScore).toBe(95);
		expect(studentView.data.records).toHaveLength(2);
		expect((await call('GET', `/behavior/${recordId}/photo`, { token: targetToken })).status).toBe(200);

		// Classmate cannot see target's records or photo
		const classmateView = await call('GET', '/behavior', { token: classmateToken });
		expect(classmateView.status).toBe(200);
		expect(classmateView.data.records).toHaveLength(0);
		expect((await call('GET', `/behavior/${recordId}/photo`, { token: classmateToken })).status).toBe(403);

		// Staff room view sorts lowest score first (target 95 before classmate 100)
		const roomView = await call('GET', `/behavior?classroomId=${m2Room.id}`, { token: adminToken });
		expect(roomView.status).toBe(200);
		expect(roomView.data.summaries[0].student.id).toBe(target.id);
		expect(roomView.data.summaries[0].currentScore).toBe(95);

		// Delete cleans up record and R2 photo
		expect((await call('DELETE', `/behavior/${recordId}`, { token: homeroomToken })).status).toBe(200);
		expect((await call('GET', `/behavior/${recordId}/photo`, { token: adminToken })).status).toBe(404);
	});
});

describe('security hardening', () => {
	test('sets defense-in-depth security headers and exposes /health', async () => {
		const health = await call('GET', '/health');
		expect(health.status).toBe(200);
		expect(health.data).toEqual({ ok: true });
		expect(health.headers.get('x-content-type-options')).toBe('nosniff');
		expect(health.headers.get('x-frame-options')).toBe('DENY');
		expect(health.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
		expect(health.headers.get('permissions-policy')).toContain('camera=(self)');
	});

	test('student can set a personal password, invalidating old tokens, and homeroom teacher can reset it', async () => {
		const room = await prisma.classroom.findFirstOrThrow({ where: { grade: 2 } });
		const student = await prisma.student.create({
			data: { code: 'SEC901', number: 88, prefix: 'ด.ช.', firstName: 'รหัส', lastName: 'ส่วนตัว', classroomId: room.id }
		});
		const defaultPassword = `${student.code}${student.number}`;

		const firstLogin = await call('POST', '/auth/student', { body: { code: student.code, password: defaultPassword } });
		expect(firstLogin.status).toBe(200);
		const oldToken = firstLogin.data.token as string;

		const meBefore = await call('GET', '/auth/me', { token: oldToken });
		expect(meBefore.data.hasCustomPassword).toBe(false);

		const changed = await call('POST', '/auth/student/password/change', {
			token: oldToken,
			body: { currentPassword: defaultPassword, newPassword: 'MySecret99!' }
		});
		expect(changed.status).toBe(200);
		const freshToken = changed.data.token as string;

		// Old token invalidated immediately; default password rejected; new password accepted
		expect((await call('GET', '/auth/me', { token: oldToken })).status).toBe(401);
		expect((await call('POST', '/auth/student', { body: { code: student.code, password: defaultPassword } })).status).toBe(401);
		expect((await call('POST', '/auth/student', { body: { code: student.code, password: 'MySecret99!' } })).status).toBe(200);
		expect((await call('GET', '/auth/me', { token: freshToken })).data.hasCustomPassword).toBe(true);

		// Homeroom teacher resets password back to default
		expect((await call('POST', `/students/${student.id}/reset-password`, { token: homeroomToken })).status).toBe(200);
		expect((await call('GET', '/auth/me', { token: freshToken })).status).toBe(401);
		expect((await call('POST', '/auth/student', { body: { code: student.code, password: defaultPassword } })).status).toBe(200);
	});

	test('deleting an individual student also cleans up their R2 leave attachment and behavior photo', async () => {
		const room = await prisma.classroom.findFirstOrThrow({ where: { grade: 2 } });
		const student = await prisma.student.create({
			data: { code: 'SEC902', number: 89, prefix: 'ด.ญ.', firstName: 'ลบ', lastName: 'ไฟล์แนบ', classroomId: room.id }
		});
		const studentToken = (
			await call('POST', '/auth/student', { body: { code: student.code, password: `${student.code}${student.number}` } })
		).data.token as string;

		const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
		const leave = await call('POST', '/leaves', {
			token: studentToken,
			body: { type: 'SICK', startDate: '2026-12-09', endDate: '2026-12-09', reason: 'ทดสอบลบ R2' }
		});
		const leaveForm = new FormData();
		leaveForm.append('file', new File([pngBytes], 'leave.png', { type: 'image/png' }));
		await call('PUT', `/leaves/${leave.data.id}/attachment`, { token: studentToken, form: leaveForm });

		const behavior = await call('POST', '/behavior', {
			token: homeroomToken,
			body: { studentId: student.id, date: '2026-12-09', points: -5, category: 'ความประพฤติ', reason: 'ทดสอบลบ R2' }
		});
		const behForm = new FormData();
		behForm.append('file', new File([pngBytes], 'beh.png', { type: 'image/png' }));
		await call('PUT', `/behavior/${behavior.data.id}/photo`, { token: homeroomToken, form: behForm });

		const leaveRow = await prisma.leaveRequest.findUniqueOrThrow({ where: { id: leave.data.id }, select: { attachmentKey: true } });
		const behRow = await prisma.behaviorRecord.findUniqueOrThrow({ where: { id: behavior.data.id }, select: { photoKey: true } });
		expect(await getObject(leaveRow.attachmentKey!)).not.toBeNull();
		expect(await getObject(behRow.photoKey!)).not.toBeNull();

		// Delete student and confirm both R2 files are deleted
		expect((await call('DELETE', `/students/${student.id}`, { token: adminToken })).status).toBe(200);
		expect(await getObject(leaveRow.attachmentKey!)).toBeNull();
		expect(await getObject(behRow.photoKey!)).toBeNull();
	});
});
