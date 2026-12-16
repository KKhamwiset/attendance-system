import { beforeAll, describe, expect, mock, test } from 'bun:test';
import { resetDatabase } from './setup';

// The AI client is replaced by a stub: tests never call the real API, and we can see what the app sends it.
const prompts: { prompt: string; system?: string; images?: unknown[] }[] = [];
let aiEnabled = false;
mock.module('../src/shared/ai', () => ({
	isAiEnabled: () => aiEnabled,
	askClaude: async (options: { prompt: string; system?: string; images?: unknown[] }) => {
		prompts.push(options);
		return 'สรุปจาก AI (ทดสอบ)';
	},
	askClaudeJson: async (options: { prompt: string; system?: string; images?: unknown[] }) => {
		prompts.push(options);
		return {
			text: '{}',
			data: { vendor: 'ร้านทดสอบ', date: '2026-12-12', items: [], total: 4850, description: 'กระดาษ', suggestedProjectId: 'not-a-real-id', reason: null }
		};
	}
}));

const { app } = await import('../src/index');
const { prisma } = await import('../src/shared/db');

async function call(method: string, path: string, { token, body, form }: { token?: string; body?: unknown; form?: FormData } = {}) {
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
	return { status: response.status, data: (await response.json()) as any };
}

// Tuesday 2026-12-15 (timetable day 2)
const TUESDAY = '2026-12-15';
let adminToken: string;
let mathToken: string;
let teacherIds: { math: string; math2: string; thai: string; art: string };
let classroomId: string;
let studentId: string;

beforeAll(async () => {
	await resetDatabase();
	await prisma.user.create({ data: { email: 'director@test.local', name: 'ผอ.ทดสอบ', passwordHash: await Bun.password.hash('admin-password'), role: 'ADMIN' } });
	const pinHash = await Bun.password.hash('1234');
	const mathSubject = await prisma.subject.create({ data: { grade: 1, code: 'ค21101', name: 'คณิตศาสตร์' } });
	const math = await prisma.teacher.create({ data: { name: 'ครูเลข', pinHash, subjects: { connect: [{ id: mathSubject.id }] } } });
	const math2 = await prisma.teacher.create({ data: { name: 'ครูเลขสอง', pinHash, subjects: { connect: [{ id: mathSubject.id }] } } });
	const thai = await prisma.teacher.create({ data: { name: 'ครูไทย', pinHash } });
	const art = await prisma.teacher.create({ data: { name: 'ครูศิลปะ', pinHash } });
	teacherIds = { math: math.id, math2: math2.id, thai: thai.id, art: art.id };
	const classroom = await prisma.classroom.create({ data: { name: 'ม.1/1', grade: 1, room: '1' } });
	classroomId = classroom.id;
	studentId = (await prisma.student.create({ data: { code: 'D001', number: 1, prefix: 'ด.ช.', firstName: 'ทดสอบ', lastName: 'ระบบ', classroomId } })).id;
	// ครูเลข teaches period 1 on Tuesday; ครูไทย teaches period 1 elsewhere, so she is busy then.
	const other = await prisma.classroom.create({ data: { name: 'ม.1/2', grade: 1, room: '2' } });
	await prisma.scheduleSlot.createMany({
		data: [
			{ classroomId, teacherId: math.id, subject: 'ค21101 คณิตศาสตร์', day: 2, period: 1, room: '101' },
			{ classroomId: other.id, teacherId: thai.id, subject: 'ท21101 ภาษาไทย', day: 2, period: 1, room: '102' },
			{ classroomId: other.id, teacherId: math2.id, subject: 'ค21101 คณิตศาสตร์', day: 3, period: 1, room: '102' },
			{ classroomId: other.id, teacherId: math2.id, subject: 'ค21101 คณิตศาสตร์', day: 4, period: 1, room: '102' }
		]
	});
	adminToken = (await call('POST', '/auth/login', { body: { email: 'director@test.local', password: 'admin-password' } })).data.token;
	mathToken = (await call('POST', '/auth/pin', { body: { teacherId: math.id, pin: '1234' } })).data.token;
	expect(adminToken && mathToken).toBeTruthy();
});

describe('teacher leave (ฝ่ายบุคคล)', () => {
	let leaveId: string;

	test('a teacher files their own leave; it waits for approval and counts the periods it affects', async () => {
		const response = await call('POST', '/staff-leaves', {
			token: mathToken,
			body: { type: 'SICK', startDate: TUESDAY, endDate: TUESDAY, reason: 'ไข้หวัด', teacherId: teacherIds.thai }
		});
		expect(response.status).toBe(200);
		expect(response.data.teacherId).toBe(teacherIds.math); // the teacherId in the body is ignored for teachers
		expect(response.data.status).toBe('PENDING');
		expect(response.data.affectedPeriods).toBe(1);
		leaveId = response.data.id;
	});

	test('an overlapping leave is refused', async () => {
		const response = await call('POST', '/staff-leaves', { token: mathToken, body: { type: 'PERSONAL', startDate: TUESDAY, endDate: TUESDAY, reason: 'ธุระ' } });
		expect(response.status).toBe(409);
	});

	test('only the admin approves, and a teacher sees only their own leaves', async () => {
		expect((await call('PATCH', `/staff-leaves/${leaveId}/review`, { token: mathToken, body: { status: 'APPROVED' } })).status).toBe(403);
		const approved = await call('PATCH', `/staff-leaves/${leaveId}/review`, { token: adminToken, body: { status: 'APPROVED' } });
		expect(approved.data.status).toBe('APPROVED');
		await call('POST', '/staff-leaves', { token: adminToken, body: { teacherId: teacherIds.art, type: 'OFFICIAL', startDate: '2026-12-20', endDate: '2026-12-20', reason: 'อบรม' } });
		const mine = await call('GET', '/staff-leaves', { token: mathToken });
		expect(mine.data.map((leave: any) => leave.teacherName)).toEqual(['ครูเลข']);
		expect((await call('GET', '/staff-leaves', { token: adminToken })).data).toHaveLength(2);
		expect(await prisma.auditLog.count({ where: { action: 'staff_leave.review' } })).toBe(1);
	});

	test('a teacher cannot delete a leave once it is reviewed', async () => {
		expect((await call('DELETE', `/staff-leaves/${leaveId}`, { token: mathToken })).status).toBe(400);
	});
});

describe('substitutions (ฝ่ายวิชาการ)', () => {
	test('the day lists the away teacher’s periods, with free teachers ranked: same subject first', async () => {
		const response = await call('GET', `/substitutions?date=${TUESDAY}`, { token: adminToken });
		expect(response.status).toBe(200);
		expect(response.data.teachersAway.map((teacher: any) => teacher.name)).toEqual(['ครูเลข']);
		expect(response.data.periods).toHaveLength(1);
		const [period] = response.data.periods;
		expect(period.substitution).toBeNull();
		const names = period.candidates.map((candidate: any) => candidate.name);
		expect(names[0]).toBe('ครูเลขสอง'); // teaches the same subject
		expect(names).not.toContain('ครูไทย'); // busy in the timetable
		expect(names).not.toContain('ครูเลข'); // on leave
	});

	test('assigning a busy teacher is refused; a free one is saved and shows up in their own list', async () => {
		const base = { date: TUESDAY, period: 1, classroomId, subject: 'ค21101 คณิตศาสตร์', absentTeacherId: teacherIds.math };
		expect((await call('POST', '/substitutions', { token: adminToken, body: { ...base, substituteTeacherId: teacherIds.thai } })).status).toBe(409);
		const saved = await call('POST', '/substitutions', { token: adminToken, body: { ...base, substituteTeacherId: teacherIds.math2 } });
		expect(saved.status).toBe(200);
		const day = await call('GET', `/substitutions?date=${TUESDAY}`, { token: adminToken });
		expect(day.data.periods[0].substitution.teacher.name).toBe('ครูเลขสอง');
		// the same teacher cannot be put in two rooms in one period
		const otherRoom = await prisma.classroom.findFirstOrThrow({ where: { name: 'ม.1/2' } });
		expect(
			(await call('POST', '/substitutions', { token: adminToken, body: { ...base, classroomId: otherRoom.id, substituteTeacherId: teacherIds.math2 } })).status
		).toBe(409);
	});

	test('teachers cannot see or change the day plan', async () => {
		expect((await call('GET', `/substitutions?date=${TUESDAY}`, { token: mathToken })).status).toBe(403);
	});
});

describe('budget projects (ฝ่ายงบประมาณและแผนงาน)', () => {
	let projectId: string;

	test('spending is summed per project, with an alert when it runs past the budget', async () => {
		const created = await call('POST', '/budget/projects', {
			token: adminToken,
			body: { fiscalYear: 2570, name: 'กีฬาสี', department: 'GENERAL', budget: 1000, progress: 50 }
		});
		projectId = created.data.id;
		await call('POST', `/budget/projects/${projectId}/expenses`, { token: adminToken, body: { date: TUESDAY, description: 'เสื้อ', amount: 700.5 } });
		await call('POST', `/budget/projects/${projectId}/expenses`, { token: adminToken, body: { date: TUESDAY, description: 'ถ้วย', amount: 400 } });
		const list = await call('GET', '/budget/projects?fiscalYear=2570', { token: adminToken });
		expect(list.data.totalSpent).toBe(1100.5);
		expect(list.data.projects[0].remaining).toBe(-100.5);
		expect(list.data.projects[0].alert).toBe('over');
	});

	test('only the admin manages budgets', async () => {
		expect((await call('GET', '/budget/projects', { token: mathToken })).status).toBe(403);
		expect((await call('POST', `/budget/projects/${projectId}/expenses`, { token: mathToken, body: { date: TUESDAY, description: 'x', amount: 1 } })).status).toBe(403);
	});
});

describe('director overview and AI', () => {
	test('the overview gathers the four departments in one answer', async () => {
		const response = await call('GET', '/dashboard/overview', { token: adminToken });
		expect(response.status).toBe(200);
		expect(response.data.rooms.map((room: any) => room.name)).toEqual(['ม.1/1', 'ม.1/2']);
		expect(response.data.teachers.total).toBe(4);
		expect(response.data).toHaveProperty('budget.fiscalYear');
		expect((await call('GET', '/dashboard/overview', { token: mathToken })).status).toBe(403);
	});

	test('with no API key the AI routes say so in Thai', async () => {
		aiEnabled = false;
		expect((await call('GET', '/ai/status', { token: mathToken })).data).toEqual({ enabled: false });
	});

	test('the brief sends the AI school numbers but no student names', async () => {
		aiEnabled = true;
		prompts.length = 0;
		const response = await call('POST', '/ai/brief', { token: adminToken });
		expect(response.data.text).toBe('สรุปจาก AI (ทดสอบ)');
		expect(prompts[0]!.prompt).toContain('ม.1/1');
		expect(prompts[0]!.prompt).not.toContain(studentId);
		expect(prompts[0]!.prompt).not.toContain('ทดสอบ ระบบ');
		expect((await call('POST', '/ai/brief', { token: mathToken })).status).toBe(403);
	});

	test('a support plan is built from the student’s records without their name', async () => {
		prompts.length = 0;
		const response = await call('POST', '/ai/support-plan', { token: mathToken, body: { studentId } });
		expect(response.status).toBe(200);
		expect(prompts[0]!.prompt).not.toContain('ทดสอบ');
		expect(prompts[0]!.prompt).toContain('ม.1');
	});

	test('a receipt is read from an image, and a suggested project that does not exist is dropped', async () => {
		const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
		const form = new FormData();
		form.append('file', new File([png], 'receipt.png', { type: 'image/png' }));
		const response = await call('POST', '/ai/read-receipt', { token: adminToken, form });
		expect(response.status).toBe(200);
		expect(response.data.total).toBe(4850);
		expect(response.data.suggestedProjectId).toBeNull();
		expect(prompts.at(-1)!.images).toHaveLength(1);
	});
});
