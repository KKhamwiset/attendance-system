import type { AttendanceSession, AuditLogEntry, Status } from '#lib/types.js';
import { TODAY_KEY } from '#lib/utils/date.js';
import { apiClient } from './api.svelte.js';

class AttendanceStore {
	/** Today's attendance sessions (all rooms). */
	sessions = $state<AttendanceSession[]>([]);

	async load() {
		this.sessions = await apiClient.request<AttendanceSession[]>(`/attendance?date=${TODAY_KEY}`);
	}

	clear() {
		this.sessions = [];
	}

	removeForClassroom(classroomId: string) {
		this.sessions = this.sessions.filter((session) => session.classroomId !== classroomId);
	}

	/** Today's session for a classroom + period, if it has been checked. */
	getSession(classroomId: string, period: number) {
		return this.sessions.find((session) => session.classroomId === classroomId && session.period === period);
	}

	async saveSession(classroomId: string, period: number, subjectCode: string, records: Record<string, Status>) {
		const savedSession = await apiClient.request<AttendanceSession>('/attendance', {
			method: 'PUT',
			body: { classroomId, date: TODAY_KEY, period, subjectCode, records }
		});
		this.sessions = [...this.sessions.filter((session) => session.id !== savedSession.id), savedSession];
	}

	/** Change history (admin): newest first; pass the previous page's `nextCursor` as `before` for older entries. */
	loadAuditLogs(filters: { category?: string; classroomId?: string; before?: string }) {
		const query = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => !!entry[1]));
		return apiClient.request<{ entries: AuditLogEntry[]; nextCursor: string | null }>(`/audit-logs?${query}`);
	}
}

export const attendanceStore = new AttendanceStore();
