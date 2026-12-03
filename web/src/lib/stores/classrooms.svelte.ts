import type { Classroom } from '#lib/types.js';
import { apiClient } from './api.svelte.js';
import { attendanceStore } from './attendance.svelte.js';
import { studentStore } from './students.svelte.js';

class ClassroomStore {
	classrooms = $state<Classroom[]>([]);

	setAll(classrooms: Classroom[]) {
		this.classrooms = classrooms;
	}

	getById(id: string) {
		return this.classrooms.find((classroom) => classroom.id === id);
	}

	syncHomeroomForTeacher(teacherId: string, homeroomClassroomIds: string[]) {
		for (const classroom of this.classrooms) {
			const isHomeroom = classroom.homeroomTeacherIds.includes(teacherId);
			const shouldBeHomeroom = homeroomClassroomIds.includes(classroom.id);
			if (shouldBeHomeroom && !isHomeroom) {
				classroom.homeroomTeacherIds.push(teacherId);
			}
			if (!shouldBeHomeroom && isHomeroom) {
				classroom.homeroomTeacherIds = classroom.homeroomTeacherIds.filter((id) => id !== teacherId);
			}
		}
	}

	removeHomeroomTeacher(teacherId: string) {
		for (const classroom of this.classrooms) {
			classroom.homeroomTeacherIds = classroom.homeroomTeacherIds.filter((id) => id !== teacherId);
		}
	}

	async upsert(classroom: Omit<Classroom, 'id'> & { id?: string }, isAdmin: boolean) {
		const { id, ...classroomFields } = classroom;
		// Only admins may change homeroom teachers.
		const body = isAdmin
			? classroomFields
			: { name: classroomFields.name, grade: classroomFields.grade, room: classroomFields.room };
		const savedClassroom = await apiClient.request<Classroom>(id ? `/classrooms/${id}` : '/classrooms', {
			method: id ? 'PATCH' : 'POST',
			body
		});
		const index = this.classrooms.findIndex((existing) => existing.id === savedClassroom.id);
		if (index >= 0) {
			this.classrooms[index] = savedClassroom;
		} else {
			this.classrooms.push(savedClassroom);
		}
	}

	async delete(id: string) {
		await apiClient.request(`/classrooms/${id}`, { method: 'DELETE' });
		this.classrooms = this.classrooms.filter((classroom) => classroom.id !== id);
		studentStore.removeForClassroom(id);
		attendanceStore.removeForClassroom(id);
	}

	/** Excel import (admin): create missing classrooms/teachers and upsert students in one transaction. */
	importExcel(
		classrooms: {
			name: string;
			grade: number;
			room?: string;
			teacherNames?: string[];
			students: { line: number; number: number; code: string; prefix: string; firstName: string; lastName: string }[];
		}[],
		skipped?: string[]
	) {
		return apiClient.request<{
			classroomsCreated: number;
			classroomsUpdated: number;
			teachersCreated: number;
			created: number;
			updated: number;
		}>('/import/classrooms', {
			method: 'POST',
			body: { classrooms, ...(skipped?.length ? { skipped } : {}) }
		});
	}
}

export const classroomStore = new ClassroomStore();
