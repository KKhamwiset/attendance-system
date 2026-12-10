// Loads (and clears) the data every page reads, so the auth store only has to say when: on start, login and logout.
import type { Classroom, Teacher } from '#lib/types.js';
import { apiClient } from './api.svelte.js';
import { schoolStore } from './school.svelte.js';
import { teacherStore } from './teachers.svelte.js';
import { classroomStore } from './classrooms.svelte.js';
import { studentStore } from './students.svelte.js';
import { academicStore } from './academic.svelte.js';
import { attendanceStore } from './attendance.svelte.js';
import { leaveStore } from './leaves.svelte.js';
import { faceStore } from './face.svelte.js';

/** Teachers and rooms (public), plus students when `includeStudents` (signed in only). */
export async function refreshDirectory(includeStudents: boolean) {
	const schedule = await apiClient.request<{ teachers: Teacher[]; classrooms: Classroom[] }>('/schedule');
	teacherStore.setAll(schedule.teachers);
	classroomStore.setAll(schedule.classrooms);
	if (includeStudents) {
		await studentStore.load();
	}
}

/** Public data for everyone; the signed-in extras are loaded for staff and cleared for guests and students. */
export async function loadAppData(isStaff: boolean) {
	await Promise.all([refreshDirectory(false), academicStore.loadPublic(), schoolStore.load()]);
	if (isStaff) {
		await Promise.all([studentStore.load(), attendanceStore.load(), academicStore.loadPrivate(), leaveStore.loadPending()]);
	} else {
		studentStore.clear();
		attendanceStore.clear();
		academicStore.clearPrivate();
		leaveStore.clearPending();
		faceStore.clear();
	}
}
