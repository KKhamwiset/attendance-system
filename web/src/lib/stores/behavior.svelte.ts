import type { BehaviorRecord, BehaviorResponse } from '#lib/types.js';
import { apiClient } from './api.svelte.js';

class BehaviorStore {
	async list(filters: { classroomId?: string; studentId?: string; from?: string; to?: string } = {}): Promise<BehaviorResponse> {
		const params = new URLSearchParams();
		if (filters.classroomId) {
			params.set('classroomId', filters.classroomId);
		}
		if (filters.studentId) {
			params.set('studentId', filters.studentId);
		}
		if (filters.from) {
			params.set('from', filters.from);
		}
		if (filters.to) {
			params.set('to', filters.to);
		}
		const qs = params.toString();
		return apiClient.request<BehaviorResponse>(qs ? `/behavior?${qs}` : '/behavior');
	}

	async create(payload: {
		studentId: string;
		date: string;
		points: number;
		category: string;
		reason: string;
		notifyLine?: boolean;
	}): Promise<BehaviorRecord> {
		return apiClient.request<BehaviorRecord>('/behavior', { method: 'POST', body: payload });
	}

	async uploadPhoto(id: string, file: File): Promise<BehaviorRecord> {
		return apiClient.uploadFile<BehaviorRecord>(`/behavior/${id}/photo`, file, 1600);
	}

	async fetchPhotoBlob(id: string, signal?: AbortSignal): Promise<Blob> {
		return apiClient.fetchBlob(`/api/behavior/${id}/photo`, signal);
	}

	async remove(id: string): Promise<void> {
		await apiClient.request(`/behavior/${id}`, { method: 'DELETE' });
	}
}

export const behaviorStore = new BehaviorStore();
