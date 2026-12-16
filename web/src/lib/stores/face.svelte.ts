import type { FaceEnrollment, FaceScanResult, GateCheckIn, TeacherFaceEnrollment } from '#lib/types.js';
import { FACE_MODEL } from '#lib/utils/face.js';
import { apiClient } from './api.svelte.js';

/** Face check-in at the school gate (students and teachers): enrollments and today's arrivals. */
class FaceStore {
	checkIns = $state<GateCheckIn[]>([]);

	async loadCheckIns(date?: string) {
		const query = date ? `?date=${date}` : '';
		const response = await apiClient.request<{ date: string; checkIns: GateCheckIn[] }>(`/face/check-ins${query}`);
		this.checkIns = response.checkIns;
		return response;
	}

	async scan(descriptor: number[]) {
		const result = await apiClient.request<FaceScanResult>('/face/scan', { method: 'POST', body: { model: FACE_MODEL, descriptor } });
		if (result.matched && !result.alreadyCheckedIn) {
			const { person, checkIn } = result;
			this.checkIns = [
				{
					id: `${person.kind}:${person.id}:${checkIn.checkedInAt}`,
					kind: person.kind,
					personId: person.id,
					code: person.code,
					number: person.number,
					name: person.name,
					classroomId: person.classroomId,
					classroomName: person.classroomName,
					status: checkIn.status,
					checkedInAt: checkIn.checkedInAt,
					recordedByName: ''
				},
				...this.checkIns
			];
		}
		return result;
	}

	listEnrollments(classroomId: string) {
		return apiClient.request<FaceEnrollment[]>(`/face/enrollments?classroomId=${encodeURIComponent(classroomId)}`);
	}

	listTeacherEnrollments() {
		return apiClient.request<TeacherFaceEnrollment[]>('/face/teacher-enrollments');
	}

	enroll(kind: 'student' | 'teacher', id: string, descriptors: number[][]) {
		return apiClient.request<{ photoCount: number }>(`/face/${kind === 'student' ? 'students' : 'teachers'}/${id}`, {
			method: 'PUT',
			body: { model: FACE_MODEL, descriptors, consent: true }
		});
	}

	removeEnrollment(kind: 'student' | 'teacher', id: string) {
		return apiClient.request<{ ok: true }>(`/face/${kind === 'student' ? 'students' : 'teachers'}/${id}`, { method: 'DELETE' });
	}

	clear() {
		this.checkIns = [];
	}
}

export const faceStore = new FaceStore();
