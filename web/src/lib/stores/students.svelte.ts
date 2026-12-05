import type { Student } from '#lib/types.js';
import { apiClient } from './api.svelte.js';
import { avatarStore } from './avatars.svelte.js';

class StudentStore {
	students = $state<Student[]>([]);

	async load() {
		this.students = await apiClient.request<Student[]>('/students');
	}

	clear() {
		this.students = [];
	}

	getByClassroom(classroomId: string) {
		return this.students
			.filter((student) => student.classroomId === classroomId)
			.sort((first, second) => first.number - second.number);
	}

	removeForClassroom(classroomId: string) {
		this.students = this.students.filter((student) => student.classroomId !== classroomId);
	}

	private upsertLocal(student: Student) {
		const index = this.students.findIndex((existing) => existing.id === student.id);
		if (index >= 0) {
			this.students[index] = student;
		} else {
			this.students.push(student);
		}
	}

	async upsert(student: Omit<Student, 'id'> & { id?: string }) {
		// hasAvatar is a read-only flag; a new student has no nickname yet (only edits send it).
		const { id, hasAvatar: _hasAvatar, nickname, ...studentFields } = student;
		const savedStudent = await apiClient.request<Student>(id ? `/students/${id}` : '/students', {
			method: id ? 'PATCH' : 'POST',
			body: id ? { ...studentFields, nickname: nickname ?? null } : studentFields
		});
		this.upsertLocal(savedStudent);
		return savedStudent;
	}

	async uploadAvatar(studentId: string, file: File) {
		const savedStudent = await apiClient.uploadFile<Student>(`/students/${studentId}/avatar`, file);
		this.upsertLocal(savedStudent);
		avatarStore.bump('STUDENT', studentId);
	}

	async removeAvatar(studentId: string) {
		const savedStudent = await apiClient.request<Student>(`/students/${studentId}/avatar`, { method: 'DELETE' });
		this.upsertLocal(savedStudent);
		avatarStore.bump('STUDENT', studentId);
	}

	async delete(id: string) {
		await apiClient.request(`/students/${id}`, { method: 'DELETE' });
		this.students = this.students.filter((student) => student.id !== id);
	}
}

export const studentStore = new StudentStore();
