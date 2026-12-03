import type { AuthUser, Classroom, Role, Teacher } from '#lib/types.js';
import { apiClient } from './api.svelte.js';
import { toastStore } from './toast.svelte.js';
import { avatarStore } from './avatars.svelte.js';
import { schoolStore } from './school.svelte.js';
import { teacherStore } from './teachers.svelte.js';
import { classroomStore } from './classrooms.svelte.js';
import { studentStore } from './students.svelte.js';
import { academicStore } from './academic.svelte.js';
import { attendanceStore } from './attendance.svelte.js';

class AuthStore {
	user = $state<AuthUser | null>(null);
	isReady = $state(false);

	constructor() {
		apiClient.onTokenCleared = () => {
			this.user = null;
		};
	}

	get token() {
		return apiClient.token;
	}

	get role(): Role {
		return !this.user ? 'guest' : this.user.role === 'ADMIN' ? 'admin' : 'teacher';
	}

	get currentTeacherId() {
		return this.user?.teacherId ?? '';
	}

	get currentTeacher(): Teacher {
		return teacherStore.getById(this.currentTeacherId) ?? { id: '', name: this.user?.name ?? '' };
	}

	get currentAvatarUrl() {
		return this.user ? avatarStore.getUrl(this.user.role, this.user.id, this.user.hasAvatar) : null;
	}

	canManageClassroom(classroomId: string) {
		if (this.role === 'admin') {
			return true;
		}
		return this.role === 'teacher' && !!classroomStore.getById(classroomId)?.homeroomTeacherIds.includes(this.currentTeacherId);
	}

	// ---------- session lifecycle ----------
	async initialize() {
		try {
			if (apiClient.token) {
				this.user = await apiClient.request<AuthUser>('/auth/me').catch(() => null);
			}
			await this.loadAll();
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			this.isReady = true;
		}
	}

	async refreshDirectory(includeStudents = !!this.user) {
		const schedule = await apiClient.request<{ teachers: Teacher[]; classrooms: Classroom[] }>('/schedule');
		teacherStore.setAll(schedule.teachers);
		classroomStore.setAll(schedule.classrooms);
		if (includeStudents) {
			await studentStore.load();
		}
	}

	async loadAll(activeUser: AuthUser | null = this.user) {
		const [schedule] = await Promise.all([
			apiClient.request<{ teachers: Teacher[]; classrooms: Classroom[] }>('/schedule'),
			academicStore.loadPublic(),
			schoolStore.load()
		]);
		teacherStore.setAll(schedule.teachers);
		classroomStore.setAll(schedule.classrooms);
		if (activeUser) {
			await Promise.all([studentStore.load(), attendanceStore.load(), academicStore.loadPrivate()]);
		} else {
			studentStore.clear();
			attendanceStore.clear();
			academicStore.clearPrivate();
		}
	}

	private async startSession(token: string) {
		apiClient.setToken(token);
		const signedInUser = await apiClient.request<AuthUser>('/auth/me');
		await this.loadAll(signedInUser);
		// Commit user only after all session data is loaded so protected pages never flash empty.
		this.user = signedInUser;
	}

	async loginAdmin(email: string, password: string) {
		const { token } = await apiClient.request<{ token: string }>('/auth/login', { method: 'POST', body: { email, password } });
		await this.startSession(token);
	}

	/** The token is kept in this browser (~180 days) so the device stays signed in. */
	async loginTeacher(teacherId: string, pin: string) {
		const { token } = await apiClient.request<{ token: string }>('/auth/pin', { method: 'POST', body: { teacherId, pin } });
		await this.startSession(token);
	}

	/** Teacher changes own PIN; other devices are signed out, this one keeps going with a new token. */
	async changePin(currentPin: string, newPin: string) {
		const { token } = await apiClient.request<{ token: string }>('/auth/pin/change', { method: 'POST', body: { currentPin, newPin } });
		apiClient.setToken(token);
	}

	/** Admin changes own password; other admin sessions are signed out, this one keeps going with a new token. */
	async changePassword(currentPassword: string, newPassword: string) {
		const { token } = await apiClient.request<{ token: string }>('/auth/password/change', {
			method: 'POST',
			body: { currentPassword, newPassword }
		});
		apiClient.setToken(token);
	}

	async logout() {
		apiClient.setToken(null);
		await this.loadAll(null);
	}

	// ---------- own profile ----------
	private syncOwnProfile(updated: AuthUser, bumpAvatar = false) {
		this.user = updated;
		if (updated.role === 'TEACHER') {
			teacherStore.syncProfile(updated.id, updated.name, updated.hasAvatar);
		}
		if (bumpAvatar) {
			avatarStore.bump(updated.role, updated.id);
		}
	}

	async updateProfile(name: string) {
		const updated = await apiClient.request<AuthUser>('/profile', { method: 'PATCH', body: { name } });
		this.syncOwnProfile(updated);
	}

	async uploadAvatar(file: File) {
		const updated = await apiClient.uploadFile<AuthUser>('/profile/avatar', file);
		this.syncOwnProfile(updated, true);
	}

	async removeAvatar() {
		const updated = await apiClient.request<AuthUser>('/profile/avatar', { method: 'DELETE' });
		this.syncOwnProfile(updated, true);
	}
}

export const authStore = new AuthStore();
