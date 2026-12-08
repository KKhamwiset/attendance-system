import type { LeaveRequest, LeaveRequestStatus, LeaveType } from '#lib/types.js';
import { apiClient } from './api.svelte.js';

class LeaveStore {
	/** Pending leave requests cached for sidebar alert badges (staff only). */
	pendingLeaves = $state<LeaveRequest[]>([]);

	async loadPending(): Promise<void> {
		try {
			this.pendingLeaves = await this.list({ status: 'PENDING' });
		} catch {
			this.pendingLeaves = [];
		}
	}

	clearPending(): void {
		this.pendingLeaves = [];
	}

	countPendingFor(classroomIds?: string[]): number {
		if (!classroomIds) {
			return this.pendingLeaves.length;
		}
		if (classroomIds.length === 0) {
			return 0;
		}
		const roomSet = new Set(classroomIds);
		return this.pendingLeaves.filter((leave) => roomSet.has(leave.classroomId)).length;
	}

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
		const created = await apiClient.request<LeaveRequest>('/leaves', { method: 'POST', body: payload });
		if (created.status === 'PENDING') {
			this.pendingLeaves = [created, ...this.pendingLeaves.filter((item) => item.id !== created.id)];
		}
		return created;
	}

	async uploadAttachment(id: string, file: File): Promise<LeaveRequest> {
		return apiClient.uploadFile<LeaveRequest>(`/leaves/${id}/attachment`, file, 1600);
	}

	async fetchAttachmentBlob(id: string, signal?: AbortSignal): Promise<Blob> {
		return apiClient.fetchBlob(`/api/leaves/${id}/attachment`, signal);
	}

	async review(id: string, payload: { status: 'APPROVED' | 'REJECTED'; reviewNote?: string | null }): Promise<LeaveRequest> {
		const updated = await apiClient.request<LeaveRequest>(`/leaves/${id}/review`, { method: 'PATCH', body: payload });
		this.pendingLeaves = this.pendingLeaves.filter((item) => item.id !== updated.id);
		return updated;
	}

	async remove(id: string): Promise<void> {
		await apiClient.request(`/leaves/${id}`, { method: 'DELETE' });
		this.pendingLeaves = this.pendingLeaves.filter((item) => item.id !== id);
	}
}

export const leaveStore = new LeaveStore();
