// In-browser fake backend used only by the demo build (VITE_DEMO=1).
// Mirrors api/src/index.ts endpoints and permission rules so the demo behaves like the real app.
// Data lives in the viewer's localStorage when available.
import type { Classroom, ScheduleSlot, Status, Student, Teacher } from './store.svelte';

interface DemoUser {
	id: string;
	email: string;
	password: string;
	role: 'ADMIN' | 'TEACHER';
	teacherId: string | null;
}
interface DB {
	users: DemoUser[];
	teachers: Omit<Teacher, 'email'>[];
	classrooms: Classroom[];
	students: Student[];
	slots: ScheduleSlot[];
	attendance: Record<string, Record<string, Status>>; // `${slotId}|${date}`
}

export const DEMO_ACCOUNTS = {
	teacher: { email: 'somsri@school.ac.th', password: 'teacher1234' },
	admin: { email: 'admin@school.ac.th', password: 'admin1234' }
};

const KEY = 'attendance-demo-db-v1';
const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 10)}`;

function seed(): DB {
	let s = 42;
	const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
	const T = [
		['t1', 'สมศรี ใจดี', 'somsri', 'คณิตศาสตร์', '081-234-5678'],
		['t2', 'ประเสริฐ วงศ์ไทย', 'prasert', 'ภาษาไทย', '082-111-2222'],
		['t3', 'Jennifer Moore', 'jennifer', 'ภาษาอังกฤษ', '083-333-4444'],
		['t4', 'วิชัย ศรีสุข', 'wichai', 'ฟิสิกส์', '084-555-6666'],
		['t5', 'มาลี พรหมมา', 'malee', 'เคมี', '085-777-8888'],
		['t6', 'ธนพล แก้วมณี', 'thanaphon', 'ชีววิทยา', '086-999-0000'],
		['t7', 'อรุณี ทองคำ', 'arunee', 'สังคมศึกษา', '087-121-3434'],
		['t8', 'กิตติ บุญมา', 'kitti', 'วิทยาการคำนวณ', '088-565-7878']
	] as const;
	const teachers = T.map(([id, name, , subject, phone]) => ({ id, name, subject, phone }));
	const users: DemoUser[] = [
		{ id: 'u_admin', email: DEMO_ACCOUNTS.admin.email, password: DEMO_ACCOUNTS.admin.password, role: 'ADMIN', teacherId: null },
		...T.map(([id, , login]) => ({
			id: `u_${id}`,
			email: `${login}@school.ac.th`,
			password: DEMO_ACCOUNTS.teacher.password,
			role: 'TEACHER' as const,
			teacherId: id
		}))
	];
	const classrooms: Classroom[] = [
		{ id: 'c1', name: 'ม.4/1', grade: 4, room: 'อาคาร 2 ห้อง 201', homeroomTeacherIds: ['t1', 't3'] },
		{ id: 'c2', name: 'ม.4/2', grade: 4, room: 'อาคาร 2 ห้อง 202', homeroomTeacherIds: ['t2'] },
		{ id: 'c3', name: 'ม.5/1', grade: 5, room: 'อาคาร 3 ห้อง 301', homeroomTeacherIds: ['t1'] },
		{ id: 'c4', name: 'ม.5/2', grade: 5, room: 'อาคาร 3 ห้อง 302', homeroomTeacherIds: ['t4', 't5'] },
		{ id: 'c5', name: 'ม.6/1', grade: 6, room: 'อาคาร 4 ห้อง 401', homeroomTeacherIds: ['t6'] },
		{ id: 'c6', name: 'ม.6/2', grade: 6, room: 'อาคาร 4 ห้อง 402', homeroomTeacherIds: ['t7', 't8'] }
	];
	const FM = ['ณัฐวุฒิ', 'ภูมิพัฒน์', 'ธนกร', 'กิตติพัศ', 'ปกรณ์', 'ศุภกร', 'วรเมธ', 'ชยพล', 'พีรพัฒน์', 'อชิระ'];
	const FF = ['ณัฐธิดา', 'พิมพ์ชนก', 'ชนิดา', 'กัญญาณัฐ', 'ปุณยวีร์', 'ศิริกาญจน์', 'อริสา', 'ธัญชนก', 'มนัสนันท์', 'วรินทร'];
	const LN = ['สุขสวัสดิ์', 'ทองดี', 'มีสุข', 'แสงทอง', 'วงศ์สวัสดิ์', 'ศรีวงศ์', 'จันทร์เพ็ญ', 'พรหมสุวรรณ', 'บุญเรือง', 'รัตนพันธ์', 'อินทร์แก้ว', 'เพชรรัตน์'];
	const students: Student[] = [];
	let code = 66001;
	for (const c of classrooms) {
		const n = 14 + Math.floor(rnd() * 5);
		for (let i = 1; i <= n; i++) {
			const male = i <= n / 2;
			const pool = male ? FM : FF;
			students.push({
				id: `s${code}`,
				code: String(code++),
				number: i,
				prefix: male ? 'นาย' : 'นางสาว',
				firstName: pool[Math.floor(rnd() * pool.length)],
				lastName: LN[Math.floor(rnd() * LN.length)],
				classroomId: c.id
			});
		}
	}
	const slots: ScheduleSlot[] = [];
	classrooms.forEach((c, ci) => {
		for (let day = 1; day <= 5; day++)
			for (let p = 1; p <= 7; p++) {
				if ((p + day + ci) % 6 === 0) continue;
				const t = teachers[(p * 3 + day * 5 + ci * 2) % teachers.length];
				slots.push({
					id: `sl_${c.id}_${day}_${p}`,
					classroomId: c.id,
					teacherId: t.id,
					subject: t.subject,
					day,
					period: p,
					room: t.subject === 'วิทยาการคำนวณ' ? 'ห้องคอมพิวเตอร์ 1' : t.subject === 'เคมี' ? 'ห้องปฏิบัติการเคมี' : c.room
				});
			}
	});
	const attendance: DB['attendance'] = {};
	const d = new Date();
	let count = 0;
	while (count < 10) {
		d.setDate(d.getDate() - 1);
		const wd = d.getDay();
		if (wd === 0 || wd === 6) continue;
		count++;
		const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
		for (const sl of slots.filter((x) => x.day === wd)) {
			const rec: Record<string, Status> = {};
			for (const st of students.filter((x) => x.classroomId === sl.classroomId)) {
				const r = rnd();
				const flaky = st.number % 7 === 3;
				rec[st.id] = r < (flaky ? 0.7 : 0.9) ? 'present' : r < 0.95 ? 'late' : r < 0.98 ? 'absent' : 'leave';
			}
			attendance[`${sl.id}|${key}`] = rec;
		}
	}
	return { users, teachers, classrooms, students, slots, attendance };
}

let db: DB = load();
function load(): DB {
	try {
		const raw = localStorage.getItem(KEY);
		if (raw) return JSON.parse(raw);
	} catch {}
	return seed();
}
function persist() {
	try {
		localStorage.setItem(KEY, JSON.stringify(db));
	} catch {}
}
export function resetDemo() {
	db = seed();
	persist();
}

class Http extends Error {
	constructor(
		public status: number,
		message: string
	) {
		super(message);
	}
}
const fail = (status: number, message: string): never => {
	throw new Http(status, message);
};

function userFrom(token: string | null) {
	const id = token?.startsWith('demo:') ? token.slice(5) : null;
	return db.users.find((u) => u.id === id) ?? null;
}
const needUser = (u: DemoUser | null) => u ?? fail(401, 'กรุณาเข้าสู่ระบบ');
const needAdmin = (u: DemoUser | null) => (needUser(u).role === 'ADMIN' ? u! : fail(403, 'เฉพาะผู้ดูแลระบบ'));
function needManage(u: DemoUser | null, classroomId: string) {
	const user = needUser(u);
	if (user.role === 'ADMIN') return user;
	const c = db.classrooms.find((x) => x.id === classroomId) ?? fail(404, 'ไม่พบข้อมูล');
	return c.homeroomTeacherIds.includes(user.teacherId ?? '') ? user : fail(403, 'คุณไม่ใช่ครูประจำชั้นของห้องนี้');
}
function visible(u: DemoUser): Set<string> | null {
	if (u.role === 'ADMIN') return null;
	const ids = new Set<string>();
	for (const c of db.classrooms) if (c.homeroomTeacherIds.includes(u.teacherId ?? '')) ids.add(c.id);
	for (const s of db.slots) if (s.teacherId === u.teacherId) ids.add(s.classroomId);
	return ids;
}
const teacherDto = (t: DB['teachers'][number], full: boolean): Teacher => ({
	...t,
	phone: full ? t.phone : '',
	email: full ? (db.users.find((u) => u.teacherId === t.id)?.email ?? '') : ''
});
function uniqueCheck(ok: boolean) {
	if (!ok) fail(409, 'ข้อมูลซ้ำกับที่มีอยู่แล้ว (เช่น รหัส ชื่อห้อง หรืออีเมล)');
}

function route(method: string, path: string, body: any, token: string | null): unknown {
	const [p, qs] = path.split('?');
	const q = new URLSearchParams(qs);
	const user = userFrom(token);
	const m = (re: RegExp) => p.match(re);
	let r: RegExpMatchArray | null;

	if (method === 'POST' && p === '/auth/login') {
		const u = db.users.find((x) => x.email === String(body?.email ?? '').toLowerCase() && x.password === body?.password);
		if (!u) fail(401, 'อีเมลหรือรหัสผ่านไม่ถูกต้อง');
		return { token: `demo:${u!.id}` };
	}
	if (method === 'GET' && p === '/auth/me') {
		const u = needUser(user);
		const t = db.teachers.find((x) => x.id === u.teacherId);
		return { id: u.id, email: u.email, role: u.role, teacherId: u.teacherId, name: t?.name ?? 'ผู้ดูแลระบบ' };
	}
	if (method === 'GET' && p === '/schedule') {
		return {
			teachers: db.teachers.map((t) => teacherDto(t, user?.role === 'ADMIN' || t.id === user?.teacherId)),
			classrooms: db.classrooms,
			slots: db.slots
		};
	}

	// students
	if (method === 'GET' && p === '/students') {
		const v = visible(needUser(user));
		const cid = q.get('classroomId');
		return db.students.filter((s) => (!v || v.has(s.classroomId)) && (!cid || s.classroomId === cid));
	}
	if (method === 'POST' && p === '/students') {
		needManage(user, body.classroomId);
		uniqueCheck(!db.students.some((s) => s.code === body.code));
		const st = { ...body, id: uid('s') } as Student;
		db.students.push(st);
		return st;
	}
	if ((r = m(/^\/students\/([^/]+)$/))) {
		const i = db.students.findIndex((s) => s.id === r![1]);
		if (i < 0) fail(404, 'ไม่พบข้อมูล');
		needManage(user, db.students[i].classroomId);
		if (method === 'PATCH') {
			if (body.classroomId) needManage(user, body.classroomId);
			if (body.code) uniqueCheck(!db.students.some((s) => s.code === body.code && s.id !== r![1]));
			db.students[i] = { ...db.students[i], ...body, id: r[1] };
			return db.students[i];
		}
		if (method === 'DELETE') {
			db.students.splice(i, 1);
			return { ok: true };
		}
	}

	// classrooms
	if (method === 'POST' && p === '/classrooms') {
		needAdmin(user);
		uniqueCheck(!db.classrooms.some((c) => c.name === body.name));
		const c = { ...body, id: uid('c') } as Classroom;
		db.classrooms.push(c);
		return c;
	}
	if ((r = m(/^\/classrooms\/([^/]+)$/))) {
		const id = r[1];
		if (method === 'PATCH') {
			const u = needManage(user, id);
			if (body.homeroomTeacherIds && u.role !== 'ADMIN') fail(403, 'เฉพาะผู้ดูแลระบบที่กำหนดครูประจำชั้นได้');
			if (body.name) uniqueCheck(!db.classrooms.some((c) => c.name === body.name && c.id !== id));
			const c = db.classrooms.find((x) => x.id === id)!;
			Object.assign(c, body);
			return c;
		}
		if (method === 'DELETE') {
			needAdmin(user);
			const slotIds = new Set(db.slots.filter((s) => s.classroomId === id).map((s) => s.id));
			db.classrooms = db.classrooms.filter((c) => c.id !== id);
			db.students = db.students.filter((s) => s.classroomId !== id);
			db.slots = db.slots.filter((s) => s.classroomId !== id);
			for (const k of Object.keys(db.attendance)) if (slotIds.has(k.split('|')[0])) delete db.attendance[k];
			return { ok: true };
		}
	}

	// teachers
	if (method === 'POST' && p === '/teachers') {
		needAdmin(user);
		const email = String(body.email).toLowerCase();
		uniqueCheck(!db.users.some((u) => u.email === email));
		const t = { id: uid('t'), name: body.name, subject: body.subject, phone: body.phone };
		db.teachers.push(t);
		db.users.push({ id: uid('u'), email, password: body.password ?? uid('pw'), role: 'TEACHER', teacherId: t.id });
		for (const c of db.classrooms) if (body.homeroomClassroomIds.includes(c.id)) c.homeroomTeacherIds.push(t.id);
		return teacherDto(t, true);
	}
	if ((r = m(/^\/teachers\/([^/]+)$/))) {
		needAdmin(user);
		const id = r[1];
		const t = db.teachers.find((x) => x.id === id) ?? fail(404, 'ไม่พบข้อมูล');
		const acc = db.users.find((u) => u.teacherId === id)!;
		if (method === 'PATCH') {
			const { email, password, homeroomClassroomIds, ...rest } = body;
			if (email) {
				uniqueCheck(!db.users.some((u) => u.email === email.toLowerCase() && u.id !== acc.id));
				acc.email = email.toLowerCase();
			}
			if (password) acc.password = password;
			Object.assign(t, rest);
			if (homeroomClassroomIds)
				for (const c of db.classrooms) {
					const has = c.homeroomTeacherIds.includes(id);
					const want = homeroomClassroomIds.includes(c.id);
					if (want && !has) c.homeroomTeacherIds.push(id);
					if (!want && has) c.homeroomTeacherIds = c.homeroomTeacherIds.filter((x) => x !== id);
				}
			return teacherDto(t, true);
		}
		if (method === 'DELETE') {
			db.teachers = db.teachers.filter((x) => x.id !== id);
			db.users = db.users.filter((u) => u.id !== acc.id);
			for (const c of db.classrooms) c.homeroomTeacherIds = c.homeroomTeacherIds.filter((x) => x !== id);
			for (const s of db.slots) if (s.teacherId === id) s.teacherId = null;
			return { ok: true };
		}
	}

	// attendance
	if (method === 'GET' && p === '/attendance') {
		const v = visible(needUser(user));
		const from = q.get('from') ?? '';
		const to = q.get('to') ?? '';
		const slotClass = new Map(db.slots.map((s) => [s.id, s.classroomId]));
		const out: DB['attendance'] = {};
		for (const [k, rec] of Object.entries(db.attendance)) {
			const [sid, date] = k.split('|');
			if (date < from || date > to) continue;
			if (v && !v.has(slotClass.get(sid) ?? '')) continue;
			out[k] = rec;
		}
		return out;
	}
	if (method === 'PUT' && p === '/attendance') {
		const u = needUser(user);
		const slot = db.slots.find((s) => s.id === body.slotId) ?? fail(404, 'ไม่พบข้อมูล');
		if (u.role !== 'ADMIN' && slot.teacherId !== u.teacherId) fail(403, 'คุณไม่ได้สอนคาบนี้');
		if (new Date(`${body.date}T00:00:00Z`).getUTCDay() !== slot.day) fail(400, 'วันที่ไม่ตรงกับวันของคาบเรียน');
		const ok = Object.keys(body.records).every((id) => db.students.some((s) => s.id === id && s.classroomId === slot.classroomId));
		if (!ok) fail(400, 'มีนักเรียนที่ไม่อยู่ในห้องนี้');
		db.attendance[`${slot.id}|${body.date}`] = { ...body.records };
		return { ok: true };
	}

	return fail(404, 'ไม่พบข้อมูล');
}

/** Same contract as fetch('/api' + path): resolves with JSON or throws {status, message}. */
export async function demoApi(method: string, path: string, body: unknown, token: string | null) {
	await new Promise((r) => setTimeout(r, 120)); // feel like a network call
	try {
		const data = route(method, path, body === undefined ? undefined : structuredClone(body), token);
		if (method !== 'GET') persist();
		return { status: 200, data: structuredClone(data) };
	} catch (e) {
		if (e instanceof Http) return { status: e.status, data: { message: e.message } };
		throw e;
	}
}
