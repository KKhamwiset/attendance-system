import type { Classroom, Student, Teacher } from '#lib/types.js';
import { apiClient } from './api.svelte.js';
import { avatarStore } from './avatars.svelte.js';
import { attendanceStore } from './attendance.svelte.js';

class RosterStore {
	teachers = $state<Teacher[]>([]);
	classrooms = $state<Classroom[]>([]);
	students = $state<Student[]>([]);

	async loadPublic() {
		const schedule = await apiClient.request<{ teachers: Teacher[]; classrooms: Classroom[] }>('/schedule');
		this.teachers = schedule.teachers;
		this.classrooms = schedule.classrooms;
	}

	async loadPrivate() {
		this.students = await apiClient.request<Student[]>('/students');
	}

	clearPrivate() {
		this.students = [];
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

	// ---------- local sync ----------
	upsertLocalTeacher(teacher: Teacher) {
		const index = this.teachers.findIndex((existing) => existing.id === teacher.id);
		if (index >= 0) {
			this.teachers[index] = teacher;
		} else {
			this.teachers.push(teacher);
		}
	}

	syncTeacherProfile(id: string, name: string, hasAvatar?: boolean) {
		const existing = this.getTeacher(id);
		if (existing) {
			this.upsertLocalTeacher({ ...existing, name, hasAvatar });
		}
	}

	private upsertLocalStudent(student: Student) {
		const index = this.students.findIndex((existing) => existing.id === student.id);
		if (index >= 0) {
			this.students[index] = student;
		} else {
			this.students.push(student);
		}
	}

	// ---------- students ----------
	async upsertStudent(student: Omit<Student, 'id'> & { id?: string }) {
		const { id, hasAvatar: _hasAvatar, ...studentFields } = student;
		const savedStudent = await apiClient.request<Student>(id ? `/students/${id}` : '/students', {
			method: id ? 'PATCH' : 'POST',
			body: studentFields
		});
		this.upsertLocalStudent(savedStudent);
		return savedStudent;
	}

	async uploadStudentAvatar(studentId: string, file: File) {
		const savedStudent = await apiClient.uploadFile<Student>(`/students/${studentId}/avatar`, file);
		this.upsertLocalStudent(savedStudent);
		avatarStore.bump('STUDENT', studentId);
	}

	async removeStudentAvatar(studentId: string) {
		const savedStudent = await apiClient.request<Student>(`/students/${studentId}/avatar`, { method: 'DELETE' });
		this.upsertLocalStudent(savedStudent);
		avatarStore.bump('STUDENT', studentId);
	}

	async deleteStudent(id: string) {
		await apiClient.request(`/students/${id}`, { method: 'DELETE' });
		this.students = this.students.filter((student) => student.id !== id);
	}

	/** Excel import (admin): all-or-nothing upsert on the server, then reload roster. */
	async importStudents(
		rows: { line: number; classroomId: string; number: number; code: string; prefix: string; firstName: string; lastName: string }[]
	) {
		const result = await apiClient.request<{ created: number; updated: number }>('/import/students', { method: 'POST', body: { rows } });
		await this.loadPrivate();
		return result;
	}

	/** Excel import (admin): create missing classrooms/teachers and upsert students in one transaction. */
	async importClassrooms(
		classrooms: {
			name: string;
			grade: number;
			room?: string;
			teacherNames?: string[];
			students: { line: number; number: number; code: string; prefix: string; firstName: string; lastName: string }[];
		}[],
		skipped?: string[]
	) {
		const result = await apiClient.request<{
			classroomsCreated: number;
			classroomsUpdated: number;
			teachersCreated: number;
			created: number;
			updated: number;
		}>('/import/classrooms', { method: 'POST', body: { classrooms, ...(skipped?.length ? { skipped } : {}) } });
		await Promise.all([this.loadPublic(), this.loadPrivate()]);
		return result;
	}

	// ---------- classrooms ----------
	async upsertClassroom(classroom: Omit<Classroom, 'id'> & { id?: string }, isAdmin: boolean) {
		const { id, ...classroomFields } = classroom;
		// Only admins may change homeroom teachers.
		const body = isAdmin ? classroomFields : { name: classroomFields.name, grade: classroomFields.grade, room: classroomFields.room };
		const savedClassroom = await apiClient.request<Classroom>(id ? `/classrooms/${id}` : '/classrooms', { method: id ? 'PATCH' : 'POST', body });
		const index = this.classrooms.findIndex((existing) => existing.id === savedClassroom.id);
		if (index >= 0) {
			this.classrooms[index] = savedClassroom;
		} else {
			this.classrooms.push(savedClassroom);
		}
	}

	async deleteClassroom(id: string) {
		await apiClient.request(`/classrooms/${id}`, { method: 'DELETE' });
		this.classrooms = this.classrooms.filter((classroom) => classroom.id !== id);
		this.students = this.students.filter((student) => student.classroomId !== id);
		attendanceStore.removeForClassroom(id);
	}

	// ---------- teachers ----------
	/** Create (with the admin-chosen 4-digit PIN) or edit a teacher. */
	async upsertTeacher(teacher: { id?: string; name: string; pin?: string }, homeroomClassroomIds: string[]) {
		const body = teacher.id ? { name: teacher.name, homeroomClassroomIds } : { name: teacher.name, pin: teacher.pin, homeroomClassroomIds };
		const savedTeacher = await apiClient.request<Teacher>(teacher.id ? `/teachers/${teacher.id}` : '/teachers', {
			method: teacher.id ? 'PATCH' : 'POST',
			body
		});
		this.upsertLocalTeacher(savedTeacher);
		for (const classroom of this.classrooms) {
			const isHomeroom = classroom.homeroomTeacherIds.includes(savedTeacher.id);
			const shouldBeHomeroom = homeroomClassroomIds.includes(classroom.id);
			if (shouldBeHomeroom && !isHomeroom) {
				classroom.homeroomTeacherIds.push(savedTeacher.id);
			}
			if (!shouldBeHomeroom && isHomeroom) {
				classroom.homeroomTeacherIds = classroom.homeroomTeacherIds.filter((teacherId) => teacherId !== savedTeacher.id);
			}
		}
	}

	/** Admin sets a teacher's PIN; clears any lockout and signs the teacher out of every device. */
	async setTeacherPin(teacherId: string, pin: string) {
		this.upsertLocalTeacher(await apiClient.request<Teacher>(`/teachers/${teacherId}/pin`, { method: 'PUT', body: { pin } }));
	}

	async uploadTeacherAvatar(teacherId: string, file: File) {
		const savedTeacher = await apiClient.uploadFile<Teacher>(`/teachers/${teacherId}/avatar`, file);
		this.upsertLocalTeacher(savedTeacher);
		avatarStore.bump('TEACHER', teacherId);
	}

	async removeTeacherAvatar(teacherId: string) {
		const savedTeacher = await apiClient.request<Teacher>(`/teachers/${teacherId}/avatar`, { method: 'DELETE' });
		this.upsertLocalTeacher(savedTeacher);
		avatarStore.bump('TEACHER', teacherId);
	}

	async deleteTeacher(id: string) {
		await apiClient.request(`/teachers/${id}`, { method: 'DELETE' });
		this.teachers = this.teachers.filter((teacher) => teacher.id !== id);
		for (const classroom of this.classrooms)
			classroom.homeroomTeacherIds = classroom.homeroomTeacherIds.filter((teacherId) => teacherId !== id);
	}
}

export const rosterStore = new RosterStore();
