import type { Teacher, TeacherDepartment } from '#lib/types.js';
import { apiClient } from './api.svelte.js';
import { avatarStore } from './avatars.svelte.js';
import { classroomStore } from './classrooms.svelte.js';

class TeacherStore {
	teachers = $state<Teacher[]>([]);

	setAll(teachers: Teacher[]) {
		this.teachers = teachers;
	}

	getById(id: string | null | undefined) {
		return id ? this.teachers.find((teacher) => teacher.id === id) : undefined;
	}

	upsertLocal(teacher: Teacher) {
		const index = this.teachers.findIndex((existing) => existing.id === teacher.id);
		if (index >= 0) {
			this.teachers[index] = teacher;
		} else {
			this.teachers.push(teacher);
		}
	}

	syncProfile(id: string, name: string, hasAvatar?: boolean) {
		const existing = this.getById(id);
		if (existing) {
			this.upsertLocal({ ...existing, name, hasAvatar });
		}
	}

	/** Create (with the admin-chosen 4-digit PIN) or edit a teacher. */
	async upsert(
		teacher: { id?: string; name: string; pin?: string },
		homeroomClassroomIds: string[],
		subjectIds: string[],
		departments: TeacherDepartment[]
	) {
		const body = teacher.id
			? { name: teacher.name, homeroomClassroomIds, subjectIds, departments }
			: { name: teacher.name, pin: teacher.pin, homeroomClassroomIds, subjectIds, departments };
		const savedTeacher = await apiClient.request<Teacher>(teacher.id ? `/teachers/${teacher.id}` : '/teachers', {
			method: teacher.id ? 'PATCH' : 'POST',
			body
		});
		this.upsertLocal(savedTeacher);
		classroomStore.syncHomeroomForTeacher(savedTeacher.id, homeroomClassroomIds);
	}

	/** Admin sets a teacher's PIN; clears any lockout and signs the teacher out of every device. */
	async setPin(teacherId: string, pin: string) {
		this.upsertLocal(await apiClient.request<Teacher>(`/teachers/${teacherId}/pin`, { method: 'PUT', body: { pin } }));
	}

	/** A new random PIN for each teacher picked (the server draws them). The PINs come back once, for the printed handout. */
	async generatePins(teacherIds: string[]) {
		const results = await apiClient.request<{ teacher: Teacher; pin: string }[]>('/teachers/pins', { method: 'POST', body: { teacherIds } });
		for (const result of results) {
			this.upsertLocal(result.teacher);
		}
		return results;
	}

	async uploadAvatar(teacherId: string, file: File) {
		const savedTeacher = await apiClient.uploadFile<Teacher>(`/teachers/${teacherId}/avatar`, file);
		this.upsertLocal(savedTeacher);
		avatarStore.bump('TEACHER', teacherId);
	}

	async removeAvatar(teacherId: string) {
		const savedTeacher = await apiClient.request<Teacher>(`/teachers/${teacherId}/avatar`, { method: 'DELETE' });
		this.upsertLocal(savedTeacher);
		avatarStore.bump('TEACHER', teacherId);
	}

	/** Excel import; the caller reloads the directory (refreshDirectory) to pick up the new teachers. */
	importExcel(rows: { line: number; name: string; subjectCodes: string[] }[], skipped?: string[]) {
		return apiClient.request<{ created: number; updated: number }>('/import/teachers', {
			method: 'POST',
			body: { rows, ...(skipped?.length ? { skipped } : {}) }
		});
	}

	async delete(id: string) {
		await apiClient.request(`/teachers/${id}`, { method: 'DELETE' });
		this.teachers = this.teachers.filter((teacher) => teacher.id !== id);
		classroomStore.removeHomeroomTeacher(id);
	}
}

export const teacherStore = new TeacherStore();
