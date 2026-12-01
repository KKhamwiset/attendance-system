// App state backed by the Elysia API (/api, proxied by Vite to the api server).
// Shapes match the API DTOs in api/src/mappers.ts.

export type Role = 'guest' | 'teacher' | 'admin';
export type Status = 'present' | 'late' | 'absent' | 'leave';

export interface Teacher {
	id: string;
	name: string;
	email: string;
	subject: string;
	phone: string;
}
export interface Classroom {
	id: string;
	name: string; // e.g. ม.4/1
	grade: number;
	room: string;
	homeroomTeacherIds: string[];
}
export interface Student {
	id: string;
	code: string;
	number: number;
	prefix: string;
	firstName: string;
	lastName: string;
	classroomId: string;
}
export interface ScheduleSlot {
	id: string;
	classroomId: string;
	teacherId: string | null;
	subject: string;
	day: number; // 1 = Monday ... 5 = Friday
	period: number;
	room: string;
}
export interface AuthUser {
	id: string;
	email: string;
	role: 'ADMIN' | 'TEACHER';
	teacherId: string | null;
	name: string;
}

export const DAYS = ['', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์'];
export const PERIODS = [
	{ no: 1, start: '08:30', end: '09:20' },
	{ no: 2, start: '09:20', end: '10:10' },
	{ no: 3, start: '10:20', end: '11:10' },
	{ no: 4, start: '11:10', end: '12:00' },
	{ no: 5, start: '13:00', end: '13:50' },
	{ no: 6, start: '13:50', end: '14:40' },
	{ no: 7, start: '14:40', end: '15:30' }
];

export const STATUS: Record<Status, { label: string; short: string; tone: string; dot: string }> = {
	present: { label: 'มาเรียน', short: 'มา', tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
	late: { label: 'มาสาย', short: 'สาย', tone: 'bg-amber-50 text-amber-700 ring-amber-200', dot: 'bg-amber-500' },
	absent: { label: 'ขาดเรียน', short: 'ขาด', tone: 'bg-rose-50 text-rose-700 ring-rose-200', dot: 'bg-rose-500' },
	leave: { label: 'ลา', short: 'ลา', tone: 'bg-sky-50 text-sky-700 ring-sky-200', dot: 'bg-sky-500' }
};

export const toKey = (d: Date) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function schoolToday() {
	const d = new Date();
	const wd = d.getDay();
	if (wd === 6) d.setDate(d.getDate() + 2);
	if (wd === 0) d.setDate(d.getDate() + 1);
	return d;
}
export const TODAY = schoolToday();
export const TODAY_KEY = toKey(TODAY);
export const TODAY_DAY = TODAY.getDay();
const HISTORY_FROM = toKey(new Date(TODAY.getTime() - 21 * 86400000));

/** Demo build: no server, a fake backend runs in the browser (see demo-api.ts). */
export const DEMO = import.meta.env.VITE_DEMO === '1';
/** App link: the demo build uses hash routing (#/path) since it is served as a single static file. */
export const to = (path: string) => (DEMO ? `#${path}` : path);
/** Query params of the current route (with hash routing they live after the `#/path?`). */
export const routeParams = (url: { hash: string; searchParams: { get(k: string): string | null } }) =>
	DEMO && url.hash.includes('?') ? new URLSearchParams(url.hash.split('?')[1]) : url.searchParams;

class ApiError extends Error {
	constructor(
		public status: number,
		message: string
	) {
		super(message);
	}
}

function readToken() {
	try {
		return globalThis.localStorage?.getItem('token') ?? null;
	} catch {
		return null;
	}
}

class AppState {
	token = $state<string | null>(readToken());
	user = $state<AuthUser | null>(null);
	ready = $state(false);
	teachers = $state<Teacher[]>([]);
	classrooms = $state<Classroom[]>([]);
	students = $state<Student[]>([]);
	slots = $state<ScheduleSlot[]>([]);
	attendance = $state<Record<string, Record<string, Status>>>({});
	toasts = $state<{ id: number; text: string; tone: 'ok' | 'err' }[]>([]);

	get role(): Role {
		return !this.user ? 'guest' : this.user.role === 'ADMIN' ? 'admin' : 'teacher';
	}
	get currentTeacherId() {
		return this.user?.teacherId ?? '';
	}
	get me(): Teacher {
		return (
			this.teacher(this.currentTeacherId) ?? { id: '', name: this.user?.name ?? '', email: this.user?.email ?? '', subject: '', phone: '' }
		);
	}

	// ---------- http ----------
	async api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
		if (DEMO) {
			const { demoApi } = await import('./demo-api');
			const { status, data } = await demoApi(init.method ?? 'GET', path, init.body, this.token);
			if (status >= 400) {
				if (status === 401 && this.token && path !== '/auth/login') this.setToken(null);
				throw new ApiError(status, (data as { message: string }).message);
			}
			return data as T;
		}
		const res = await fetch(`/api${path}`, {
			method: init.method ?? 'GET',
			headers: {
				...(init.body !== undefined && { 'content-type': 'application/json' }),
				...(this.token && { authorization: `Bearer ${this.token}` })
			},
			body: init.body !== undefined ? JSON.stringify(init.body) : undefined
		});
		const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
		if (!res.ok) {
			if (res.status === 401 && this.token && path !== '/auth/login') this.setToken(null);
			const msg = typeof data === 'object' && data?.message ? data.message : `เกิดข้อผิดพลาด (${res.status})`;
			throw new ApiError(res.status, msg);
		}
		return data as T;
	}
	private setToken(t: string | null) {
		this.token = t;
		try {
			if (t) localStorage.setItem('token', t);
			else localStorage.removeItem('token');
		} catch {}
		if (!t) this.user = null;
	}

	// ---------- session ----------
	async init() {
		try {
			if (this.token) this.user = await this.api<AuthUser>('/auth/me').catch(() => null);
			await this.loadAll();
		} catch (e) {
			this.toast((e as Error).message, 'err');
		} finally {
			this.ready = true;
		}
	}
	async loadAll() {
		const s = await this.api<{ teachers: Teacher[]; classrooms: Classroom[]; slots: ScheduleSlot[] }>('/schedule');
		this.teachers = s.teachers;
		this.classrooms = s.classrooms;
		this.slots = s.slots;
		if (this.user) {
			const [students, attendance] = await Promise.all([
				this.api<Student[]>('/students'),
				this.api<Record<string, Record<string, Status>>>(`/attendance?from=${HISTORY_FROM}&to=${TODAY_KEY}`)
			]);
			this.students = students;
			this.attendance = attendance;
		} else {
			this.students = [];
			this.attendance = {};
		}
	}
	async login(email: string, password: string) {
		const { token } = await this.api<{ token: string }>('/auth/login', { method: 'POST', body: { email, password } });
		this.setToken(token);
		this.user = await this.api<AuthUser>('/auth/me');
		await this.loadAll();
	}
	async logout() {
		this.setToken(null);
		await this.loadAll();
	}

	// ---------- lookups ----------
	teacher(id: string | null | undefined) {
		return id ? this.teachers.find((t) => t.id === id) : undefined;
	}
	classroom(id: string) {
		return this.classrooms.find((c) => c.id === id);
	}
	studentsOf(classroomId: string) {
		return this.students.filter((s) => s.classroomId === classroomId).sort((a, b) => a.number - b.number);
	}
	canManage(classroomId: string) {
		if (this.role === 'admin') return true;
		return this.role === 'teacher' && !!this.classroom(classroomId)?.homeroomTeacherIds.includes(this.currentTeacherId);
	}
	record(slotId: string, date = TODAY_KEY) {
		return this.attendance[`${slotId}|${date}`];
	}
	/** All attendance records (any date) for slots of a classroom. */
	classRecords(classroomId: string) {
		const ids = new Set(this.slots.filter((s) => s.classroomId === classroomId).map((s) => s.id));
		return Object.entries(this.attendance)
			.filter(([k]) => ids.has(k.split('|')[0]))
			.map(([, v]) => v);
	}

	toast(text: string, tone: 'ok' | 'err' = 'ok') {
		const id = Date.now() + Math.random();
		this.toasts.push({ id, text, tone });
		setTimeout(() => (this.toasts = this.toasts.filter((t) => t.id !== id)), 3200);
	}
	/** Run an API action; toast success or the server's error message. Returns true on success. */
	async act(fn: () => Promise<unknown>, okText: string) {
		try {
			await fn();
			this.toast(okText);
			return true;
		} catch (e) {
			this.toast((e as Error).message, 'err');
			return false;
		}
	}

	// ---------- mutations ----------
	async saveRecord(slotId: string, records: Record<string, Status>, date = TODAY_KEY) {
		await this.api('/attendance', { method: 'PUT', body: { slotId, date, records } });
		this.attendance[`${slotId}|${date}`] = { ...records };
	}
	async upsertStudent(s: Omit<Student, 'id'> & { id?: string }) {
		const { id, ...body } = s;
		const saved = await this.api<Student>(id ? `/students/${id}` : '/students', { method: id ? 'PATCH' : 'POST', body });
		const i = this.students.findIndex((x) => x.id === saved.id);
		if (i >= 0) this.students[i] = saved;
		else this.students.push(saved);
	}
	async removeStudent(id: string) {
		await this.api(`/students/${id}`, { method: 'DELETE' });
		this.students = this.students.filter((s) => s.id !== id);
	}
	async upsertClassroom(c: Omit<Classroom, 'id'> & { id?: string }) {
		const { id, ...body } = c;
		// Only admins may change homeroom teachers.
		const payload = this.role === 'admin' ? body : { name: body.name, grade: body.grade, room: body.room };
		const saved = await this.api<Classroom>(id ? `/classrooms/${id}` : '/classrooms', { method: id ? 'PATCH' : 'POST', body: payload });
		const i = this.classrooms.findIndex((x) => x.id === saved.id);
		if (i >= 0) this.classrooms[i] = saved;
		else this.classrooms.push(saved);
	}
	async removeClassroom(id: string) {
		await this.api(`/classrooms/${id}`, { method: 'DELETE' });
		this.classrooms = this.classrooms.filter((c) => c.id !== id);
		this.students = this.students.filter((s) => s.classroomId !== id);
		this.slots = this.slots.filter((s) => s.classroomId !== id);
	}
	async upsertTeacher(t: Omit<Teacher, 'id'> & { id?: string; password?: string }, homeroomClassroomIds: string[]) {
		const { id, ...rest } = t;
		const body = { ...rest, password: rest.password || undefined, homeroomClassroomIds };
		const saved = await this.api<Teacher>(id ? `/teachers/${id}` : '/teachers', { method: id ? 'PATCH' : 'POST', body });
		const i = this.teachers.findIndex((x) => x.id === saved.id);
		if (i >= 0) this.teachers[i] = saved;
		else this.teachers.push(saved);
		for (const c of this.classrooms) {
			const has = c.homeroomTeacherIds.includes(saved.id);
			const want = homeroomClassroomIds.includes(c.id);
			if (want && !has) c.homeroomTeacherIds.push(saved.id);
			if (!want && has) c.homeroomTeacherIds = c.homeroomTeacherIds.filter((x) => x !== saved.id);
		}
	}
	async removeTeacher(id: string) {
		await this.api(`/teachers/${id}`, { method: 'DELETE' });
		this.teachers = this.teachers.filter((t) => t.id !== id);
		for (const c of this.classrooms) c.homeroomTeacherIds = c.homeroomTeacherIds.filter((x) => x !== id);
		for (const s of this.slots) if (s.teacherId === id) s.teacherId = null;
	}
}

export const app = new AppState();

export const periodOf = (no: number) => PERIODS.find((p) => p.no === no)!;
export const fullName = (s: Student) => `${s.prefix}${s.firstName} ${s.lastName}`;

export function rateOf(recs: Record<string, Status>[]) {
	let ok = 0,
		all = 0;
	for (const r of recs)
		for (const v of Object.values(r)) {
			all++;
			if (v === 'present' || v === 'late') ok++;
		}
	return all ? Math.round((ok / all) * 1000) / 10 : 0;
}

export function thaiDate(d: Date) {
	return d.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
