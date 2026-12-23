import type { AuthUser, Role, Teacher } from '#lib/types.js';
import { canUseFeature, type DepartmentFeature } from '#lib/utils/departments.js';
import { apiClient } from './api.svelte.js';
import { toastStore } from './toast.svelte.js';
import { avatarStore } from './avatars.svelte.js';
import { teacherStore } from './teachers.svelte.js';
import { classroomStore } from './classrooms.svelte.js';
import { loadAppData } from './app-data.js';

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
		if (!this.user) {
			return 'guest';
		}
		return this.user.role === 'ADMIN' ? 'admin' : this.user.role === 'STUDENT' ? 'student' : 'teacher';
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

	/** School-wide features that depend on the teacher's ฝ่าย (the admin always can). */
	canUse(feature: DepartmentFeature) {
		return canUseFeature(this.user, feature);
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
			await loadAppData(isStaff(this.user));
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			this.isReady = true;
		}
	}

	private async startSession(token: string) {
		apiClient.setToken(token);
		const signedInUser = await apiClient.request<AuthUser>('/auth/me');
		await loadAppData(isStaff(signedInUser));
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

	/** Student: student code + password (the code followed by เลขที่); also kept on this device. */
	async loginStudent(code: string, password: string) {
		const { token } = await apiClient.request<{ token: string }>('/auth/student', { method: 'POST', body: { code, password } });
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

	/** Student sets or changes own personal password; invalidates older sessions and refreshes user flags. */
	async changeStudentPassword(currentPassword: string, newPassword: string) {
		const { token } = await apiClient.request<{ token: string }>('/auth/student/password/change', {
			method: 'POST',
			body: { currentPassword, newPassword }
		});
		apiClient.setToken(token);
		if (this.user) {
			this.user = { ...this.user, hasCustomPassword: true };
		}
	}

	async logout() {
		apiClient.setToken(null);
		await loadAppData(false);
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

	async updateNickname(nickname: string) {
		const updated = await apiClient.request<AuthUser>('/profile/nickname', { method: 'PATCH', body: { nickname } });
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

/** Rosters, attendance and private settings are for staff; a student account only has its own profile. */
const isStaff = (user: AuthUser | null) => !!user && user.role !== 'STUDENT';

export const authStore = new AuthStore();
