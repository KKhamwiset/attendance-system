import { beforeAll, describe, expect, setSystemTime, test } from 'bun:test';
import { app } from '../src/index';
import { prisma } from '../src/shared/db';
import { FaceService, findBestMatch } from '../src/modules/face/service';

async function call(method: string, path: string, { token, body }: { token?: string; body?: unknown } = {}) {
	const headers: Record<string, string> = { 'content-type': 'application/json' };
	if (token) {
		headers.authorization = `Bearer ${token}`;
	}
	const response = await app.handle(new Request(`http://localhost/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined }));
	return { status: response.status, data: (await response.json()) as any };
}

/** A unit-length 128-number "face" pointing mostly along one axis, so faces with different axes are far apart. */
function face(axis: number, jitter = 0) {
	const values = Array.from({ length: 128 }, (_, index) => (index === axis ? 1 : 0) + (index === (axis + 1) % 128 ? jitter : 0));
	return values;
}

let homeroomToken: string;
let otherTeacherToken: string;
let studentIds: string[];

beforeAll(async () => {
	const pinHash = await Bun.password.hash('1234');
	const homeroomTeacher = await prisma.teacher.create({ data: { name: 'ครูหน้าประตู', pinHash } });
	const otherTeacher = await prisma.teacher.create({ data: { name: 'ครูห้องอื่น', pinHash } });
	const classroom = await prisma.classroom.create({
		data: { name: 'ม.2/9', grade: 2, room: 'ห้อง 209', homeroomTeachers: { connect: [{ id: homeroomTeacher.id }] } }
	});
	studentIds = [];
	for (const [index, firstName] of ['เอ', 'บี'].entries()) {
		const student = await prisma.student.create({
			data: { code: `F00${index + 1}`, number: index + 1, prefix: 'ด.ญ.', firstName, lastName: 'สแกน', classroomId: classroom.id }
		});
		studentIds.push(student.id);
	}
	await prisma.period.upsert({ where: { number: 0 }, create: { number: 0, start: '08:00', end: '08:30' }, update: { start: '08:00', end: '08:30' } });
	homeroomToken = (await call('POST', '/auth/pin', { body: { teacherId: homeroomTeacher.id, pin: '1234' } })).data.token;
	otherTeacherToken = (await call('POST', '/auth/pin', { body: { teacherId: otherTeacher.id, pin: '1234' } })).data.token;
});

describe('face matching', () => {
	test('picks the closest student under the threshold', () => {
		const profiles = [
			{ studentId: 'a', descriptors: [Float32Array.from(face(0))] },
			{ studentId: 'b', descriptors: [Float32Array.from(face(5))] }
		];
		expect(findBestMatch(face(0, 0.1), profiles)).toMatchObject({ matched: true, studentId: 'a' });
		expect(findBestMatch(face(9), profiles)).toEqual({ matched: false, reason: 'unknown' });
	});

	test('two students about equally close is ambiguous, not a guess', () => {
		const profiles = [
			{ studentId: 'a', descriptors: [Float32Array.from(face(0, 0.2))] },
			{ studentId: 'b', descriptors: [Float32Array.from(face(0, -0.2))] }
		];
		expect(findBestMatch(face(0), profiles)).toEqual({ matched: false, reason: 'ambiguous' });
	});
});

describe('face enrollment and gate scan', () => {
	test('only the homeroom teacher (or admin) can enroll, and consent is required', async () => {
		const body = { descriptors: [face(10), face(10, 0.05)], consent: true };
		expect((await call('PUT', `/face/students/${studentIds[0]}`, { token: otherTeacherToken, body })).status).toBe(403);
		expect((await call('PUT', `/face/students/${studentIds[0]}`, { token: homeroomToken, body: { ...body, consent: false } })).status).toBe(400);
		const response = await call('PUT', `/face/students/${studentIds[0]}`, { token: homeroomToken, body });
		expect(response.status).toBe(200);
		expect(response.data).toEqual({ studentId: studentIds[0], photoCount: 2 });
		await call('PUT', `/face/students/${studentIds[1]}`, { token: homeroomToken, body: { descriptors: [face(40)], consent: true } });
		const logs = await prisma.auditLog.findMany({ where: { action: 'face.enroll' } });
		expect(logs).toHaveLength(2);
	});

	test('a wrong-sized descriptor is rejected', async () => {
		const response = await call('POST', '/face/scan', { token: homeroomToken, body: { descriptor: [1, 2, 3] } });
		expect(response.status).toBe(400);
	});

	test('a scan records the arrival once per day, late after homeroom starts', async () => {
		setSystemTime(new Date('2026-12-07T01:15:00Z')); // 08:15 in Bangkok
		try {
			const first = await call('POST', '/face/scan', { token: otherTeacherToken, body: { descriptor: face(10, 0.02) } });
			expect(first.status).toBe(200);
			expect(first.data).toMatchObject({ matched: true, alreadyCheckedIn: false, student: { id: studentIds[0], classroomName: 'ม.2/9' }, checkIn: { status: 'late' } });
			const again = await call('POST', '/face/scan', { token: otherTeacherToken, body: { descriptor: face(10) } });
			expect(again.data).toMatchObject({ matched: true, alreadyCheckedIn: true });

			const stranger = await call('POST', '/face/scan', { token: otherTeacherToken, body: { descriptor: face(90) } });
			expect(stranger.data).toEqual({ matched: false, reason: 'unknown' });

			const list = await call('GET', '/face/check-ins?date=2026-12-07', { token: homeroomToken });
			expect(list.data.checkIns).toHaveLength(1);
			expect(list.data.checkIns[0]).toMatchObject({ studentId: studentIds[0], status: 'late', recordedByName: 'ครูห้องอื่น' });
		} finally {
			setSystemTime();
		}
	});

	test('an early scan is on time, and a removed face no longer matches', async () => {
		setSystemTime(new Date('2026-12-08T00:40:00Z')); // 07:40 in Bangkok
		try {
			const scan = await call('POST', '/face/scan', { token: homeroomToken, body: { descriptor: face(40) } });
			expect(scan.data).toMatchObject({ matched: true, checkIn: { status: 'present' } });
			expect((await call('DELETE', `/face/students/${studentIds[1]}`, { token: homeroomToken })).status).toBe(200);
			const after = await call('POST', '/face/scan', { token: homeroomToken, body: { descriptor: face(40) } });
			expect(after.data).toEqual({ matched: false, reason: 'unknown' });
		} finally {
			setSystemTime();
			FaceService.clearCache();
		}
	});

	test('enrollment list shows photo counts for the room', async () => {
		const student = await prisma.student.findUniqueOrThrow({ where: { id: studentIds[0]! } });
		const response = await call('GET', `/face/enrollments?classroomId=${student.classroomId}`, { token: otherTeacherToken });
		expect(response.data).toEqual([expect.objectContaining({ studentId: studentIds[0], photoCount: 2, enrolledByName: 'ครูหน้าประตู' })]);
	});
});
