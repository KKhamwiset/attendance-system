// App state backed by the Elysia API (/api, proxied by Vite to the api server).
// Shapes match the API DTOs in api/src/mappers.ts.

export type Role = 'guest' | 'teacher' | 'admin';
export type Status = 'present' | 'late' | 'absent' | 'leave';

export interface Teacher {
	id: string;
	name: string;
	/** Admin only: whether a PIN is set / the teacher is locked out after wrong PINs. */
	hasPin?: boolean;
	locked?: boolean;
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
/** A subject of a grade level (ม.1–ม.6); suggestions for the attendance subject code. */
export interface Subject {
	id: string;
	grade: number;
	code: string;
	name: string;
}
/** One attendance check of a classroom for one period (see api/src/mappers.ts sessionDto). */
export interface AttendanceSession {
	id: string;
	classroomId: string;
	date: string;
	period: number;
	subjectCode: string;
	recordedBy: string | null;
	updatedAt: string;
	records: Record<string, Status>;
}
export interface AuthUser {
	id: string;
	email: string;
	role: 'ADMIN' | 'TEACHER';
	teacherId: string | null;
	name: string;
}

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

/** Same normalisation as the API's normCode: no spaces, Latin letters upper-cased. */
export const normCode = (s: string) => s.replace(/\s+/g, '').toUpperCase();

/** Teacher PIN length (must match PIN_RE in api/src/auth.ts). */
export const PIN_LENGTH = 4;

const SIGN_IN_PATHS =['/auth/login', '/auth/pin', '/auth/pin/change', '/auth/password/change'];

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
	subjects = $state<Subject[]>([]);
	/** Today's attendance sessions (all rooms). */
	sessions = $state<AttendanceSession[]>([]);
	toasts = $state<{ id: number; text: string; tone: 'ok' | 'err' }[]>([]);

	get role(): Role {
		return !this.user ? 'guest' : this.user.role === 'ADMIN' ? 'admin' : 'teacher';
	}
	get currentTeacherId() {
		return this.user?.teacherId ?? '';
	}
	get me(): Teacher {
		return (
			this.teacher(this.currentTeacherId) ?? { id: '', name: this.user?.name ?? '' }
		);
	}

	// ---------- http ----------
	async api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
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
			// A wrong password/PIN is a 401 too — only other 401s mean the saved token is no longer valid.
			if (res.status === 401 && this.token && !SIGN_IN_PATHS.includes(path)) this.setToken(null);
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
		const s = await this.api<{ teachers: Teacher[]; classrooms: Classroom[] }>('/schedule');
		this.teachers = s.teachers;
		this.classrooms = s.classrooms;
		if (this.user) {
			const [students, sessions, subjects] = await Promise.all([
				this.api<Student[]>('/students'),
				this.api<AttendanceSession[]>(`/attendance?date=${TODAY_KEY}`),
				this.api<Subject[]>('/subjects')
			]);
			this.students = students;
			this.sessions = sessions;
			this.subjects = subjects;
		} else {
			this.students = [];
			this.sessions = [];
			this.subjects = [];
		}
	}
	/** Admin sign-in. */
	async login(email: string, password: string) {
		const { token } = await this.api<{ token: string }>('/auth/login', { method: 'POST', body: { email, password } });
		await this.startSession(token);
	}
	/** Teacher sign-in: the token is kept in this browser (~180 days) so the device stays signed in. */
	async loginPin(teacherId: string, pin: string) {
		const { token } = await this.api<{ token: string }>('/auth/pin', { method: 'POST', body: { teacherId, pin } });
		await this.startSession(token);
	}
	/** Teacher changes own PIN; other devices are signed out, this one keeps going with a new token. */
	async changePin(currentPin: string, newPin: string) {
		const { token } = await this.api<{ token: string }>('/auth/pin/change', { method: 'POST', body: { currentPin, newPin } });
		this.setToken(token);
	}
	/** Admin changes own password; other admin sessions are signed out, this one keeps going with a new token. */
	async changePassword(currentPassword: string, newPassword: string) {
		const { token } = await this.api<{ token: string }>('/auth/password/change', {
			method: 'POST',
			body: { currentPassword, newPassword }
		});
		this.setToken(token);
	}
	private async startSession(token: string) {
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
	subjectsOf(grade: number) {
		return this.subjects.filter((s) => s.grade === grade).sort((a, b) => a.code.localeCompare(b.code, 'th'));
	}
	/** The grade's subject with this code (codes compared like the API: no spaces, upper-case). */
	subjectByCode(grade: number, code: string) {
		const c = normCode(code);
		return c ? this.subjects.find((s) => s.grade === grade && s.code === c) : undefined;
	}
	/** Today's session for a classroom + period, if it has been checked. */
	session(classroomId: string, period: number) {
		return this.sessions.find((s) => s.classroomId === classroomId && s.period === period);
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
	async saveSession(classroomId: string, period: number, subjectCode: string, records: Record<string, Status>) {
		const saved = await this.api<AttendanceSession>('/attendance', {
			method: 'PUT',
			body: { classroomId, date: TODAY_KEY, period, subjectCode, records }
		});
		this.sessions = [...this.sessions.filter((s) => s.id !== saved.id), saved];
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
		this.sessions = this.sessions.filter((s) => s.classroomId !== id);
	}
	/** Create (with the admin-chosen 4-digit PIN) or edit a teacher. */
	async upsertTeacher(t: { id?: string; name: string; pin?: string }, homeroomClassroomIds: string[]) {
		const body = t.id ? { name: t.name, homeroomClassroomIds } : { name: t.name, pin: t.pin, homeroomClassroomIds };
		const saved = await this.api<Teacher>(t.id ? `/teachers/${t.id}` : '/teachers', { method: t.id ? 'PATCH' : 'POST', body });
		this.putTeacher(saved);
		for (const c of this.classrooms) {
			const has = c.homeroomTeacherIds.includes(saved.id);
			const want = homeroomClassroomIds.includes(c.id);
			if (want && !has) c.homeroomTeacherIds.push(saved.id);
			if (!want && has) c.homeroomTeacherIds = c.homeroomTeacherIds.filter((x) => x !== saved.id);
		}
	}
	/** Admin sets a teacher's PIN; clears any lockout and signs the teacher out of every device. */
	async setPin(id: string, pin: string) {
		this.putTeacher(await this.api<Teacher>(`/teachers/${id}/pin`, { method: 'PUT', body: { pin } }));
	}
	private putTeacher(t: Teacher) {
		const i = this.teachers.findIndex((x) => x.id === t.id);
		if (i >= 0) this.teachers[i] = t;
		else this.teachers.push(t);
	}
	async upsertSubject(s: Omit<Subject, 'id'> & { id?: string }) {
		const saved = await this.api<Subject>(s.id ? `/subjects/${s.id}` : '/subjects', {
			method: s.id ? 'PATCH' : 'POST',
			body: s.id ? { code: s.code, name: s.name } : { grade: s.grade, code: s.code, name: s.name }
		});
		this.subjects = [...this.subjects.filter((x) => x.id !== saved.id), saved];
	}
	async removeSubject(id: string) {
		await this.api(`/subjects/${id}`, { method: 'DELETE' });
		this.subjects = this.subjects.filter((x) => x.id !== id);
	}
	/** Excel import (admin): all-or-nothing upsert on the server, then reload everything. */
	async importStudents(rows: { line: number; classroomId: string; number: number; code: string; prefix: string; firstName: string; lastName: string }[]) {
		const res = await this.api<{ created: number; updated: number }>('/import/students', { method: 'POST', body: { rows } });
		await this.loadAll();
		return res;
	}
	async importSubjects(rows: { line: number; grade: number; code: string; name: string }[]) {
		const res = await this.api<{ created: number; updated: number }>('/import/subjects', { method: 'POST', body: { rows } });
		this.subjects = await this.api<Subject[]>('/subjects');
		return res;
	}
	async removeTeacher(id: string) {
		await this.api(`/teachers/${id}`, { method: 'DELETE' });
		this.teachers = this.teachers.filter((t) => t.id !== id);
		for (const c of this.classrooms) c.homeroomTeacherIds = c.homeroomTeacherIds.filter((x) => x !== id);	}
}

export const app = new AppState();

export const periodOf = (no: number) => PERIODS.find((p) => p.no === no)!;
/** Period running right now (by the device clock), or undefined outside class time. */
export const currentPeriod = () => {
	const hm = new Date().toTimeString().slice(0, 5);
	return PERIODS.find((p) => hm >= p.start && hm < p.end)?.no;
};
export const fullName = (s: Student) => `${s.prefix}${s.firstName} ${s.lastName}`;

export function thaiDate(d: Date) {
	return d.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
