import type { AttendanceSession, AuditLogEntry, Status } from '#lib/types.js';
import { TODAY_KEY } from '#lib/utils/date.js';
import { apiClient } from './api.svelte.js';

const ATTENDANCE_PHOTO_MAX_SIDE = 1280;

class AttendanceStore {
	/** Today's attendance sessions (all rooms). */
	sessions = $state<AttendanceSession[]>([]);
	/** Bumped per session id after upload/delete so thumbnails re-fetch cleanly. */
	photoVersions = $state<Record<string, number>>({});

	async load() {
		this.sessions = await apiClient.request<AttendanceSession[]>(`/attendance?date=${TODAY_KEY}`);
	}

	clear() {
		this.sessions = [];
		this.photoVersions = {};
	}

	removeForClassroom(classroomId: string) {
		this.sessions = this.sessions.filter((session) => session.classroomId !== classroomId);
	}

	private upsertLocal(savedSession: AttendanceSession) {
		this.sessions = [...this.sessions.filter((session) => session.id !== savedSession.id), savedSession];
	}

	private bumpPhotoVersion(sessionId: string) {
		this.photoVersions[sessionId] = (this.photoVersions[sessionId] ?? 0) + 1;
	}

	/** Today's session for a classroom + period, if it has been checked. */
	getSession(classroomId: string, period: number) {
		return this.sessions.find((session) => session.classroomId === classroomId && session.period === period);
	}

	async saveSession(
		classroomId: string,
		period: number,
		subjectCode: string,
		records: Record<string, Status>,
		options: { date?: string; note?: string | null } = {}
	) {
		const date = options.date ?? TODAY_KEY;
		const savedSession = await apiClient.request<AttendanceSession>('/attendance', {
			method: 'PUT',
			body: {
				classroomId,
				date,
				period,
				subjectCode,
				...(options.note !== undefined ? { note: options.note } : {}),
				records
			}
		});
		if (date === TODAY_KEY) {
			this.upsertLocal(savedSession);
		}
		return savedSession;
	}

	async uploadPhoto(sessionId: string, file: File) {
		const savedSession = await apiClient.uploadFile<AttendanceSession>(`/attendance/${sessionId}/photo`, file, ATTENDANCE_PHOTO_MAX_SIDE);
		this.upsertLocal(savedSession);
		this.bumpPhotoVersion(sessionId);
		return savedSession;
	}

	async deletePhoto(sessionId: string) {
		const savedSession = await apiClient.request<AttendanceSession>(`/attendance/${sessionId}/photo`, { method: 'DELETE' });
		this.upsertLocal(savedSession);
		this.bumpPhotoVersion(sessionId);
		return savedSession;
	}

	/** Signed-in staff only: sessions for one room on any date (includes `hasPhoto`). */
	listForClassroomDate(classroomId: string, date: string) {
		return apiClient.request<AttendanceSession[]>(`/attendance?date=${date}&classroomId=${encodeURIComponent(classroomId)}`);
	}

	/** Signed-in staff only: download a session photo blob with Bearer auth. */
	fetchPhotoBlob(sessionId: string, signal?: AbortSignal) {
		return apiClient.fetchBlob(`/api/attendance/${sessionId}/photo`, signal);
	}

	/** Change history (admin): newest first; pass the previous page's `nextCursor` as `before` for older entries. */
	loadAuditLogs(filters: { category?: string; classroomId?: string; before?: string }) {
		const query = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => !!entry[1]));
		return apiClient.request<{ entries: AuditLogEntry[]; nextCursor: string | null }>(`/audit-logs?${query}`);
	}
}

export const attendanceStore = new AttendanceStore();
