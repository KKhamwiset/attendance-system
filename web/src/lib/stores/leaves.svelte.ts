import type { LeaveRequest, LeaveRequestStatus, LeaveType } from '#lib/types.js';
import { apiClient } from './api.svelte.js';

class LeaveStore {
	async list(filters: { classroomId?: string; status?: LeaveRequestStatus; date?: string } = {}): Promise<LeaveRequest[]> {
		const params = new URLSearchParams();
		if (filters.classroomId) {
			params.set('classroomId', filters.classroomId);
		}
		if (filters.status) {
			params.set('status', filters.status);
		}
		if (filters.date) {
			params.set('date', filters.date);
		}
		const qs = params.toString();
		return apiClient.request<LeaveRequest[]>(qs ? `/leaves?${qs}` : '/leaves');
	}

	async listApprovedForClassroomDate(classroomId: string, date: string): Promise<LeaveRequest[]> {
		return this.list({ classroomId, date, status: 'APPROVED' });
	}

	async create(payload: {
		studentId?: string;
		type: LeaveType;
		startDate: string;
		endDate: string;
		reason: string;
		autoApprove?: boolean;
	}): Promise<LeaveRequest> {
		return apiClient.request<LeaveRequest>('/leaves', { method: 'POST', body: payload });
	}

	async uploadAttachment(id: string, file: File): Promise<LeaveRequest> {
		return apiClient.uploadFile<LeaveRequest>(`/leaves/${id}/attachment`, file, 1600);
	}

	async fetchAttachmentBlob(id: string, signal?: AbortSignal): Promise<Blob> {
		return apiClient.fetchBlob(`/api/leaves/${id}/attachment`, signal);
	}

	async review(id: string, payload: { status: 'APPROVED' | 'REJECTED'; reviewNote?: string | null }): Promise<LeaveRequest> {
		return apiClient.request<LeaveRequest>(`/leaves/${id}/review`, { method: 'PATCH', body: payload });
	}

	async remove(id: string): Promise<void> {
		await apiClient.request(`/leaves/${id}`, { method: 'DELETE' });
	}
}

export const leaveStore = new LeaveStore();
