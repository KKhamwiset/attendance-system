import type { FaceEnrollment, FaceScanResult, GateCheckIn } from '#lib/types.js';
import { apiClient } from './api.svelte.js';

/** Face check-in at the school gate: enrollments per room and today's arrivals. */
class FaceStore {
	checkIns = $state<GateCheckIn[]>([]);

	async loadCheckIns(date?: string) {
		const query = date ? `?date=${date}` : '';
		const response = await apiClient.request<{ date: string; checkIns: GateCheckIn[] }>(`/face/check-ins${query}`);
		this.checkIns = response.checkIns;
		return response;
	}

	async scan(descriptor: number[]) {
		const result = await apiClient.request<FaceScanResult>('/face/scan', { method: 'POST', body: { descriptor } });
		if (result.matched && !result.alreadyCheckedIn) {
			this.checkIns = [
				{
					id: `${result.student.id}:${result.checkIn.checkedInAt}`,
					studentId: result.student.id,
					code: result.student.code,
					number: result.student.number,
					name: result.student.name,
					classroomId: result.student.classroomId,
					classroomName: result.student.classroomName,
					status: result.checkIn.status,
					checkedInAt: result.checkIn.checkedInAt,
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

	enroll(studentId: string, descriptors: number[][]) {
		return apiClient.request<{ studentId: string; photoCount: number }>(`/face/students/${studentId}`, {
			method: 'PUT',
			body: { descriptors, consent: true }
		});
	}

	removeEnrollment(studentId: string) {
		return apiClient.request<{ ok: true }>(`/face/students/${studentId}`, { method: 'DELETE' });
	}

	clear() {
		this.checkIns = [];
	}
}

export const faceStore = new FaceStore();
