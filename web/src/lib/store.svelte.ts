// App state backed by the Elysia API (/api, proxied by Vite to the api server).
// Shapes match the API DTOs in api/src/mappers.ts.

export type Role = 'guest' | 'teacher' | 'admin';
export type Status = 'present' | 'late' | 'absent' | 'leave';

export interface Teacher {
	id: string;
	name: string;
	hasAvatar?: boolean;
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
	hasAvatar?: boolean;
}
/** A subject of a grade level (ม.1–ม.6); suggestions for the attendance subject code. */
export interface Subject {
	id: string;
	grade: number;
	code: string;
	name: string;
}
/** One attendance check of a classroom for one period (see api/src/mappers.ts toSessionDto). */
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
	hasAvatar?: boolean;
}
export interface Toast {
	id: number;
	message: string;
	kind: 'success' | 'error';
}

/** One period of the school day (same every weekday); times are "HH:MM". Edited by the admin. */
export interface Period {
	number: number;
	start: string;
	end: string;
}
/** One change-history entry (admin log page); see api/src/shared/audit.ts. */
export interface AuditLogEntry {
	id: string;
	createdAt: string;
	actorRole: 'ADMIN' | 'TEACHER';
	actorId: string;
	actorName: string;
	action: string;
	summary: string;
	classroomId: string | null;
	details: unknown;
}
export interface SchoolInfo {
	name: string;
	hasLogo: boolean;
	hasBackground: boolean;
}

export const STATUS: Record<Status, { label: string; shortLabel: string; dotClass: string }> = {
	present: { label: 'มาเรียน', shortLabel: 'มา', dotClass: 'bg-present' },
	late: { label: 'มาสาย', shortLabel: 'สาย', dotClass: 'bg-late' },
	absent: { label: 'ขาดเรียน', shortLabel: 'ขาด', dotClass: 'bg-absent' },
	leave: { label: 'ลา', shortLabel: 'ลา', dotClass: 'bg-leave' }
};

/** Local date -> 'YYYY-MM-DD'. */
export const toDateKey = (date: Date) =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Today, or the next Monday on a weekend. */
function getSchoolDay() {
	const date = new Date();
	const weekday = date.getDay();
	if (weekday === 6) date.setDate(date.getDate() + 2);
	if (weekday === 0) date.setDate(date.getDate() + 1);
	return date;
}
export const TODAY = getSchoolDay();
export const TODAY_KEY = toDateKey(TODAY);

/** Same normalisation as the API: no spaces, Latin letters upper-cased. */
export const normalizeSubjectCode = (code: string) => code.replace(/\s+/g, '').toUpperCase();

/** Teacher PIN length (must match PIN_PATTERN in api/src/auth.ts). */
export const PIN_LENGTH = 4;

/** Endpoints where a 401 means "wrong password/PIN", not "your saved token expired". */
const SIGN_IN_PATHS = ['/auth/login', '/auth/pin', '/auth/pin/change', '/auth/password/change'];

class ApiError extends Error {
	constructor(
		public status: number,
		message: string
	) {
		super(message);
	}
}

/** Largest photo a person may pick; it is shrunk before upload, so this only guards the browser's memory. */
const MAX_IMAGE_PICK_BYTES = 15 * 1024 * 1024;

/**
 * Any image the browser can open (a 12 MB phone photo included) -> at most `maxSide` px on its long side, as WebP
 * (PNG where the browser can't write WebP). Avatars and the logo never show above 512px; the API takes at most 2 MB.
 */
export async function prepareImage(file: File, maxSide = 512): Promise<File> {
	if (file.size > MAX_IMAGE_PICK_BYTES) throw new Error('ไฟล์รูปต้องไม่เกิน 15 MB');
	const bitmap = await createImageBitmap(file).catch(() => {
		throw new Error('เปิดไฟล์นี้เป็นรูปภาพไม่ได้ — ลองใช้ไฟล์ JPG, PNG หรือ WebP');
	});
	const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(bitmap.width * scale));
	canvas.height = Math.max(1, Math.round(bitmap.height * scale));
	canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
	if (!blob) throw new Error('ย่อรูปไม่สำเร็จ — ลองไฟล์อื่น');
	return new File([blob], `image.${blob.type.split('/')[1]}`, { type: blob.type });
}

function readSavedToken() {
	try {
		return globalThis.localStorage?.getItem('token') ?? null;
	} catch {
		return null;
	}
}

class AppState {
	token = $state<string | null>(readSavedToken());
	user = $state<AuthUser | null>(null);
	isReady = $state(false);
	teachers = $state<Teacher[]>([]);
	classrooms = $state<Classroom[]>([]);
	students = $state<Student[]>([]);
	subjects = $state<Subject[]>([]);
	/** The school day's periods, loaded for everyone (public). */
	periods = $state<Period[]>([]);
	/** School name and which school images exist, loaded for everyone (public). */
	school = $state<SchoolInfo>({ name: 'โรงเรียนตัวอย่างวิทยา', hasLogo: false, hasBackground: false });
	/** Bumped after an upload; a fixed start value lets the browser cache the school images between visits. */
	schoolImageVersion = $state(1);
	private initialAvatarVersion = 1;
	avatarVersions = $state<Record<string, number>>({});
	/** Today's attendance sessions (all rooms). */
	sessions = $state<AttendanceSession[]>([]);
	toasts = $state<Toast[]>([]);

	get schoolLogoUrl() {
		return this.school.hasLogo ? `/api/school/logo?v=${this.schoolImageVersion}` : null;
	}
	get schoolBackgroundUrl() {
		return this.school.hasBackground ? `/api/school/background?v=${this.schoolImageVersion}` : null;
	}
	getAvatarUrl(role: 'ADMIN' | 'TEACHER' | 'STUDENT', id: string | null | undefined, hasAvatar?: boolean) {
		if (!id || !hasAvatar) return null;
		const kind = role === 'ADMIN' ? 'admin' : role === 'TEACHER' ? 'teacher' : 'student';
		const version = this.avatarVersions[`${kind}:${id}`] ?? this.initialAvatarVersion;
		return `/api/profile/avatar/${kind}/${id}?v=${version}`;
	}
	get currentUserAvatarUrl() {
		return this.user ? this.getAvatarUrl(this.user.role, this.user.id, this.user.hasAvatar) : null;
	}

	get role(): Role {
		return !this.user ? 'guest' : this.user.role === 'ADMIN' ? 'admin' : 'teacher';
	}
	get currentTeacherId() {
		return this.user?.teacherId ?? '';
	}
	get currentTeacher(): Teacher {
		return this.getTeacher(this.currentTeacherId) ?? { id: '', name: this.user?.name ?? '' };
	}

	// ---------- http ----------
	async request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
		const response = await fetch(`/api${path}`, {
			method: options.method ?? 'GET',
			headers: {
				...(options.body !== undefined && { 'content-type': 'application/json' }),
				...(this.token && { authorization: `Bearer ${this.token}` })
			},
			body: options.body !== undefined ? JSON.stringify(options.body) : undefined
		});
		const data = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
		if (!response.ok) {
			// A wrong password/PIN is a 401 too — only other 401s mean the saved token is no longer valid.
			if (response.status === 401 && this.token && !SIGN_IN_PATHS.includes(path)) this.setToken(null);
			const message = typeof data === 'object' && data?.message ? data.message : `เกิดข้อผิดพลาด (${response.status})`;
			throw new ApiError(response.status, message);
		}
		return data as T;
	}
	private setToken(token: string | null) {
		this.token = token;
		try {
			if (token) localStorage.setItem('token', token);
			else localStorage.removeItem('token');
		} catch {}
		if (!token) this.user = null;
	}

	// ---------- session ----------
	async initialize() {
		try {
			if (this.token) this.user = await this.request<AuthUser>('/auth/me').catch(() => null);
			await this.loadAll();
		} catch (error) {
			this.showToast((error as Error).message, 'error');
		} finally {
			this.isReady = true;
		}
	}
	async loadAll(activeUser: AuthUser | null = this.user) {
		const [schedule, periods, school] = await Promise.all([
			this.request<{ teachers: Teacher[]; classrooms: Classroom[] }>('/schedule'),
			this.request<Period[]>('/periods'),
			this.request<SchoolInfo>('/school')
		]);
		if (activeUser) {
			const [students, sessions, subjects] = await Promise.all([
				this.request<Student[]>('/students'),
				this.request<AttendanceSession[]>(`/attendance?date=${TODAY_KEY}`),
				this.request<Subject[]>('/subjects')
			]);
			this.teachers = schedule.teachers;
			this.classrooms = schedule.classrooms;
			this.periods = periods;
			this.school = school;
			this.students = students;
			this.sessions = sessions;
			this.subjects = subjects;
		} else {
			this.teachers = schedule.teachers;
			this.classrooms = schedule.classrooms;
			this.periods = periods;
			this.school = school;
			this.students = [];
			this.sessions = [];
			this.subjects = [];
		}
	}
	async loginAdmin(email: string, password: string) {
		const { token } = await this.request<{ token: string }>('/auth/login', { method: 'POST', body: { email, password } });
		await this.startSession(token);
	}
	/** The token is kept in this browser (~180 days) so the device stays signed in. */
	async loginTeacher(teacherId: string, pin: string) {
		const { token } = await this.request<{ token: string }>('/auth/pin', { method: 'POST', body: { teacherId, pin } });
		await this.startSession(token);
	}
	/** Teacher changes own PIN; other devices are signed out, this one keeps going with a new token. */
	async changePin(currentPin: string, newPin: string) {
		const { token } = await this.request<{ token: string }>('/auth/pin/change', { method: 'POST', body: { currentPin, newPin } });
		this.setToken(token);
	}
	/** Admin changes own password; other admin sessions are signed out, this one keeps going with a new token. */
	async changePassword(currentPassword: string, newPassword: string) {
		const { token } = await this.request<{ token: string }>('/auth/password/change', {
			method: 'POST',
			body: { currentPassword, newPassword }
		});
		this.setToken(token);
	}
	private async startSession(token: string) {
		this.setToken(token);
		const signedInUser = await this.request<AuthUser>('/auth/me');
		await this.loadAll(signedInUser);
		// Commit user only after all session data is loaded so protected pages never flash empty.
		this.user = signedInUser;
	}
	async logout() {
		this.setToken(null);
		await this.loadAll(null);
	}

	// ---------- lookups ----------
	getTeacher(id: string | null | undefined) {
		return id ? this.teachers.find((teacher) => teacher.id === id) : undefined;
	}
	getClassroom(id: string) {
		return this.classrooms.find((classroom) => classroom.id === id);
	}
	getStudentsInClassroom(classroomId: string) {
		return this.students.filter((student) => student.classroomId === classroomId).sort((first, second) => first.number - second.number);
	}
	canManageClassroom(classroomId: string) {
		if (this.role === 'admin') return true;
		return this.role === 'teacher' && !!this.getClassroom(classroomId)?.homeroomTeacherIds.includes(this.currentTeacherId);
	}
	getSubjectsForGrade(grade: number) {
		return this.subjects.filter((subject) => subject.grade === grade).sort((first, second) => first.code.localeCompare(second.code, 'th'));
	}
	/** The grade's subject with this code (codes compared like the API: no spaces, upper-case). */
	findSubjectByCode(grade: number, code: string) {
		const normalizedCode = normalizeSubjectCode(code);
		return normalizedCode ? this.subjects.find((subject) => subject.grade === grade && subject.code === normalizedCode) : undefined;
	}
	/** Today's session for a classroom + period, if it has been checked. */
	getSession(classroomId: string, period: number) {
		return this.sessions.find((session) => session.classroomId === classroomId && session.period === period);
	}

	showToast(message: string, kind: Toast['kind'] = 'success') {
		const id = Date.now() + Math.random();
		this.toasts.push({ id, message, kind });
		setTimeout(() => (this.toasts = this.toasts.filter((toast) => toast.id !== id)), 3200);
	}
	/** Run an API action; toast success or the server's error message. Returns true on success. */
	async runAction(action: () => Promise<unknown>, successMessage: string) {
		try {
			await action();
			this.showToast(successMessage);
			return true;
		} catch (error) {
			this.showToast((error as Error).message, 'error');
			return false;
		}
	}

	// ---------- mutations ----------
	async saveSession(classroomId: string, period: number, subjectCode: string, records: Record<string, Status>) {
		const savedSession = await this.request<AttendanceSession>('/attendance', {
			method: 'PUT',
			body: { classroomId, date: TODAY_KEY, period, subjectCode, records }
		});
		this.sessions = [...this.sessions.filter((session) => session.id !== savedSession.id), savedSession];
	}
	async upsertStudent(student: Omit<Student, 'id'> & { id?: string }) {
		const { id, hasAvatar: _hasAvatar, ...studentFields } = student;
		const savedStudent = await this.request<Student>(id ? `/students/${id}` : '/students', {
			method: id ? 'PATCH' : 'POST',
			body: studentFields
		});
		const index = this.students.findIndex((existing) => existing.id === savedStudent.id);
		if (index >= 0) this.students[index] = savedStudent;
		else this.students.push(savedStudent);
		return savedStudent;
	}
	async uploadStudentAvatar(studentId: string, file: File) {
		const savedStudent = await this.uploadFile<Student>(`/students/${studentId}/avatar`, file);
		const index = this.students.findIndex((existing) => existing.id === savedStudent.id);
		if (index >= 0) this.students[index] = savedStudent;
		else this.students.push(savedStudent);
		this.avatarVersions[`student:${studentId}`] = Date.now();
	}
	async removeStudentAvatar(studentId: string) {
		const savedStudent = await this.request<Student>(`/students/${studentId}/avatar`, { method: 'DELETE' });
		const index = this.students.findIndex((existing) => existing.id === savedStudent.id);
		if (index >= 0) this.students[index] = savedStudent;
		this.avatarVersions[`student:${studentId}`] = Date.now();
	}
	async deleteStudent(id: string) {
		await this.request(`/students/${id}`, { method: 'DELETE' });
		this.students = this.students.filter((student) => student.id !== id);
	}
	async upsertClassroom(classroom: Omit<Classroom, 'id'> & { id?: string }) {
		const { id, ...classroomFields } = classroom;
		// Only admins may change homeroom teachers.
		const body =
			this.role === 'admin' ? classroomFields : { name: classroomFields.name, grade: classroomFields.grade, room: classroomFields.room };
		const savedClassroom = await this.request<Classroom>(id ? `/classrooms/${id}` : '/classrooms', { method: id ? 'PATCH' : 'POST', body });
		const index = this.classrooms.findIndex((existing) => existing.id === savedClassroom.id);
		if (index >= 0) this.classrooms[index] = savedClassroom;
		else this.classrooms.push(savedClassroom);
	}
	async deleteClassroom(id: string) {
		await this.request(`/classrooms/${id}`, { method: 'DELETE' });
		this.classrooms = this.classrooms.filter((classroom) => classroom.id !== id);
		this.students = this.students.filter((student) => student.classroomId !== id);
		this.sessions = this.sessions.filter((session) => session.classroomId !== id);
	}
	/** Create (with the admin-chosen 4-digit PIN) or edit a teacher. */
	async upsertTeacher(teacher: { id?: string; name: string; pin?: string }, homeroomClassroomIds: string[]) {
		const body = teacher.id
			? { name: teacher.name, homeroomClassroomIds }
			: { name: teacher.name, pin: teacher.pin, homeroomClassroomIds };
		const savedTeacher = await this.request<Teacher>(teacher.id ? `/teachers/${teacher.id}` : '/teachers', {
			method: teacher.id ? 'PATCH' : 'POST',
			body
		});
		this.upsertLocalTeacher(savedTeacher);
		for (const classroom of this.classrooms) {
			const isHomeroom = classroom.homeroomTeacherIds.includes(savedTeacher.id);
			const shouldBeHomeroom = homeroomClassroomIds.includes(classroom.id);
			if (shouldBeHomeroom && !isHomeroom) classroom.homeroomTeacherIds.push(savedTeacher.id);
			if (!shouldBeHomeroom && isHomeroom)
				classroom.homeroomTeacherIds = classroom.homeroomTeacherIds.filter((teacherId) => teacherId !== savedTeacher.id);
		}
	}
	/** Admin sets a teacher's PIN; clears any lockout and signs the teacher out of every device. */
	async setTeacherPin(teacherId: string, pin: string) {
		this.upsertLocalTeacher(await this.request<Teacher>(`/teachers/${teacherId}/pin`, { method: 'PUT', body: { pin } }));
	}
	private upsertLocalTeacher(teacher: Teacher) {
		const index = this.teachers.findIndex((existing) => existing.id === teacher.id);
		if (index >= 0) this.teachers[index] = teacher;
		else this.teachers.push(teacher);
	}
	async deleteTeacher(id: string) {
		await this.request(`/teachers/${id}`, { method: 'DELETE' });
		this.teachers = this.teachers.filter((teacher) => teacher.id !== id);
		for (const classroom of this.classrooms)
			classroom.homeroomTeacherIds = classroom.homeroomTeacherIds.filter((teacherId) => teacherId !== id);
	}
	async upsertSubject(subject: Omit<Subject, 'id'> & { id?: string }) {
		const savedSubject = await this.request<Subject>(subject.id ? `/subjects/${subject.id}` : '/subjects', {
			method: subject.id ? 'PATCH' : 'POST',
			body: subject.id ? { code: subject.code, name: subject.name } : { grade: subject.grade, code: subject.code, name: subject.name }
		});
		this.subjects = [...this.subjects.filter((existing) => existing.id !== savedSubject.id), savedSubject];
	}
	async deleteSubject(id: string) {
		await this.request(`/subjects/${id}`, { method: 'DELETE' });
		this.subjects = this.subjects.filter((subject) => subject.id !== id);
	}
	/** Excel import (admin): all-or-nothing upsert on the server, then reload everything. */
	async importStudents(
		rows: { line: number; classroomId: string; number: number; code: string; prefix: string; firstName: string; lastName: string }[]
	) {
		const result = await this.request<{ created: number; updated: number }>('/import/students', { method: 'POST', body: { rows } });
		await this.loadAll();
		return result;
	}
	async importSubjects(rows: { line: number; grade: number; code: string; name: string }[]) {
		const result = await this.request<{ created: number; updated: number }>('/import/subjects', { method: 'POST', body: { rows } });
		this.subjects = await this.request<Subject[]>('/subjects');
		return result;
	}
	async importPeriods(rows: { line: number; number: number; start: string; end: string }[]) {
		const result = await this.request<{ created: number; updated: number }>('/import/periods', { method: 'POST', body: { rows } });
		this.periods = await this.request<Period[]>('/periods');
		return result;
	}
	/** Add a period or change its times (admin). */
	async savePeriod(period: Period) {
		await this.request(`/periods/${period.number}`, { method: 'PUT', body: { start: period.start, end: period.end } });
		this.periods = await this.request<Period[]>('/periods');
	}
	async deletePeriod(periodNumber: number) {
		await this.request(`/periods/${periodNumber}`, { method: 'DELETE' });
		this.periods = this.periods.filter((period) => period.number !== periodNumber);
	}
	/** Change history (admin): newest first; pass the previous page's `nextCursor` as `before` for older entries. */
	loadAuditLogs(filters: { category?: string; classroomId?: string; before?: string }) {
		const query = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => !!entry[1]));
		return this.request<{ entries: AuditLogEntry[]; nextCursor: string | null }>(`/audit-logs?${query}`);
	}
	async updateSchoolName(name: string) {
		this.school = await this.request<SchoolInfo>('/school', { method: 'PUT', body: { name } });
	}
	private async uploadFile<T>(path: string, file: File, maxSide?: number): Promise<T> {
		const formData = new FormData();
		formData.append('file', await prepareImage(file, maxSide));
		const response = await fetch(`/api${path}`, {
			method: 'PUT',
			headers: { ...(this.token && { authorization: `Bearer ${this.token}` }) },
			body: formData
		});
		const data = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
		if (!response.ok) {
			if (response.status === 401 && this.token) this.setToken(null);
			const message = typeof data === 'object' && data?.message ? data.message : `เกิดข้อผิดพลาด (${response.status})`;
			throw new ApiError(response.status, message);
		}
		return data as T;
	}
	/** The background fills the landing page, so it keeps full-HD width; the logo is small. */
	async uploadSchoolImage(kind: 'logo' | 'background', file: File) {
		await this.uploadFile(`/school/${kind}`, file, kind === 'background' ? 1920 : undefined);
		this.school = { ...this.school, [kind === 'logo' ? 'hasLogo' : 'hasBackground']: true };
		this.schoolImageVersion = Date.now();
	}
	async removeSchoolImage(kind: 'logo' | 'background') {
		await this.request(`/school/${kind}`, { method: 'DELETE' });
		this.school = { ...this.school, [kind === 'logo' ? 'hasLogo' : 'hasBackground']: false };
		this.schoolImageVersion = Date.now();
	}
	private syncOwnProfile(updated: AuthUser, bumpAvatar = false) {
		this.user = updated;
		if (updated.role === 'TEACHER') {
			const existing = this.getTeacher(updated.id);
			if (existing) this.upsertLocalTeacher({ ...existing, name: updated.name, hasAvatar: updated.hasAvatar });
		}
		if (bumpAvatar) {
			const kind = updated.role === 'ADMIN' ? 'admin' : 'teacher';
			this.avatarVersions[`${kind}:${updated.id}`] = Date.now();
		}
	}
	async updateMyProfile(name: string) {
		const updated = await this.request<AuthUser>('/profile', { method: 'PATCH', body: { name } });
		this.syncOwnProfile(updated);
	}
	async uploadMyAvatar(file: File) {
		const updated = await this.uploadFile<AuthUser>('/profile/avatar', file);
		this.syncOwnProfile(updated, true);
	}
	async removeMyAvatar() {
		const updated = await this.request<AuthUser>('/profile/avatar', { method: 'DELETE' });
		this.syncOwnProfile(updated, true);
	}
	async uploadTeacherAvatar(teacherId: string, file: File) {
		const savedTeacher = await this.uploadFile<Teacher>(`/teachers/${teacherId}/avatar`, file);
		this.upsertLocalTeacher(savedTeacher);
		this.avatarVersions[`teacher:${teacherId}`] = Date.now();
		if (this.user?.role === 'TEACHER' && this.user.id === teacherId) {
			this.user = { ...this.user, hasAvatar: true };
		}
	}
	async removeTeacherAvatar(teacherId: string) {
		const savedTeacher = await this.request<Teacher>(`/teachers/${teacherId}/avatar`, { method: 'DELETE' });
		this.upsertLocalTeacher(savedTeacher);
		this.avatarVersions[`teacher:${teacherId}`] = Date.now();
		if (this.user?.role === 'TEACHER' && this.user.id === teacherId) {
			this.user = { ...this.user, hasAvatar: false };
		}
	}
}

export const app = new AppState();

/** The period's times; a period removed from the timetable shows "–" instead of breaking old records. */
export const getPeriod = (periodNumber: number): Period =>
	app.periods.find((period) => period.number === periodNumber) ?? { number: periodNumber, start: '–', end: '–' };
/** Period number running right now (by the device clock), or undefined outside class time. */
export const getCurrentPeriod = () => {
	const currentTime = new Date().toTimeString().slice(0, 5);
	return app.periods.find((period) => currentTime >= period.start && currentTime < period.end)?.number;
};
export const getFullName = (student: Student) => `${student.prefix}${student.firstName} ${student.lastName}`;

export function formatThaiDate(date: Date) {
	return date.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

// ---------- public reports ----------

/** 'YYYY-MM-DD' -> local Date (midnight). */
export const fromDateKey = (dateKey: string) => {
	const [year, month, day] = dateKey.split('-').map(Number);
	return new Date(year!, month! - 1, day!);
};
/** 'YYYY-MM-DD' moved by a number of days. */
export const addDaysToDateKey = (dateKey: string, days: number) => {
	const date = fromDateKey(dateKey);
	date.setDate(date.getDate() + days);
	return toDateKey(date);
};
/** 'YYYY-MM-DD' -> "จ. 1 ธ.ค. 69". */
export const formatShortThaiDate = (dateKey: string) =>
	fromDateKey(dateKey).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', year: '2-digit' });

/** Background/text classes for a status cell in report tables. */
export const STATUS_CELL_CLASS: Record<Status, string> = {
	present: 'bg-present-50 text-present-ink',
	late: 'bg-late-50 text-late-ink',
	absent: 'bg-absent-100 text-absent-ink',
	leave: 'bg-leave-50 text-leave-ink'
};

export const countStatuses = (statuses: Status[]) => {
	const counts: Record<Status, number> = { present: 0, late: 0, absent: 0, leave: 0 };
	for (const status of statuses) counts[status]++;
	return counts;
};
/** Present + late, as a whole-number percentage of all records (null when there are none). */
export const getAttendanceRate = (counts: Record<Status, number>) => {
	const total = counts.present + counts.late + counts.absent + counts.leave;
	return total ? Math.round(((counts.present + counts.late) / total) * 100) : null;
};

export interface PublicSearchResult {
	students: (Student & { classroomName: string })[];
	classrooms: { id: string; name: string; room: string }[];
}
export interface StudentReport {
	student: Student & { classroom: { id: string; name: string; room: string } };
	records: { date: string; period: number; subjectCode: string; status: Status }[];
}
export interface ClassroomReport {
	classroom: { id: string; name: string; room: string; grade: number };
	students: Student[];
	sessions: AttendanceSession[];
}

/** GET /public/overview: per-room per-day status counts over a range, plus which room-periods were checked on one date. */
export interface PublicOverview {
	statusCounts: { classroomId: string; date: string; status: Status; count: number }[];
	checkedPeriodCounts: { classroomId: string; date: string; count: number }[];
	checkedOnDate: { classroomId: string; period: number; subjectCode: string; recordedBy: string | null }[];
}
