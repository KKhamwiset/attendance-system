import type { AcademicTerm, Period, PromotionPreview, SchoolHoliday, Subject } from '#lib/types.js';
import { normalizeSubjectCode } from '#lib/utils/attendance.js';
import { apiClient } from './api.svelte.js';

class AcademicStore {
	/** The school day's periods, loaded for everyone (public). */
	periods = $state<Period[]>([]);
	terms = $state<AcademicTerm[]>([]);
	holidays = $state<SchoolHoliday[]>([]);
	subjects = $state<Subject[]>([]);

	async loadPublic() {
		const [periods, calendar] = await Promise.all([
			apiClient.request<Period[]>('/periods'),
			apiClient.request<{ terms: AcademicTerm[]; holidays: SchoolHoliday[] }>('/calendar')
		]);
		this.periods = periods;
		this.terms = calendar.terms;
		this.holidays = calendar.holidays;
	}

	async loadCalendar() {
		const calendar = await apiClient.request<{ terms: AcademicTerm[]; holidays: SchoolHoliday[] }>('/calendar');
		this.terms = calendar.terms;
		this.holidays = calendar.holidays;
	}

	async loadPrivate() {
		this.subjects = await apiClient.request<Subject[]>('/subjects');
	}

	clearPrivate() {
		this.subjects = [];
	}

	get activeTerm(): AcademicTerm | undefined {
		return this.terms.find((term) => term.isActive) ?? this.terms[0];
	}

	getHoliday(dateKey: string): SchoolHoliday | undefined {
		return this.holidays.find((holiday) => holiday.date === dateKey);
	}

	/** The period's times; a period removed from the timetable shows "–" instead of breaking old records. */
	getPeriod(periodNumber: number): Period {
		return this.periods.find((period) => period.number === periodNumber) ?? { number: periodNumber, start: '–', end: '–' };
	}

	/** Period number running right now (by the device clock), or undefined outside class time. */
	getCurrentPeriod() {
		const currentTime = new Date().toTimeString().slice(0, 5);
		return this.periods.find((period) => currentTime >= period.start && currentTime < period.end)?.number;
	}

	getSubjectsForGrade(grade: number) {
		return this.subjects.filter((subject) => subject.grade === grade).sort((first, second) => first.code.localeCompare(second.code, 'th'));
	}

	/** The grade's subject with this code (codes compared like the API: no spaces, upper-case). */
	findSubjectByCode(grade: number, code: string) {
		const normalizedCode = normalizeSubjectCode(code);
		return normalizedCode ? this.subjects.find((subject) => subject.grade === grade && subject.code === normalizedCode) : undefined;
	}

	async savePeriod(period: Period) {
		await apiClient.request(`/periods/${period.number}`, { method: 'PUT', body: { start: period.start, end: period.end } });
		this.periods = await apiClient.request<Period[]>('/periods');
	}

	async deletePeriod(periodNumber: number) {
		await apiClient.request(`/periods/${periodNumber}`, { method: 'DELETE' });
		this.periods = this.periods.filter((period) => period.number !== periodNumber);
	}

	async importPeriods(rows: { line: number; number: number; start: string; end: string }[], skipped?: string[]) {
		const result = await apiClient.request<{ created: number; updated: number }>('/import/periods', {
			method: 'POST',
			body: { rows, ...(skipped?.length ? { skipped } : {}) }
		});
		this.periods = await apiClient.request<Period[]>('/periods');
		return result;
	}

	async upsertSubject(subject: Omit<Subject, 'id'> & { id?: string }) {
		const savedSubject = await apiClient.request<Subject>(subject.id ? `/subjects/${subject.id}` : '/subjects', {
			method: subject.id ? 'PATCH' : 'POST',
			body: subject.id ? { code: subject.code, name: subject.name } : { grade: subject.grade, code: subject.code, name: subject.name }
		});
		this.subjects = [...this.subjects.filter((existing) => existing.id !== savedSubject.id), savedSubject];
	}

	async deleteSubject(id: string) {
		await apiClient.request(`/subjects/${id}`, { method: 'DELETE' });
		this.subjects = this.subjects.filter((subject) => subject.id !== id);
	}

	async importSubjects(rows: { line: number; grade: number; code: string; name: string }[], skipped?: string[]) {
		const result = await apiClient.request<{ created: number; updated: number }>('/import/subjects', {
			method: 'POST',
			body: { rows, ...(skipped?.length ? { skipped } : {}) }
		});
		await this.loadPrivate();
		return result;
	}

	// ---------- academic terms & school holidays ----------
	async createTerm(payload: { year: number; semester: number; name?: string; startDate: string; endDate: string; isActive?: boolean }) {
		await apiClient.request<AcademicTerm>('/calendar/terms', { method: 'POST', body: payload });
		await this.loadCalendar();
	}

	async updateTerm(
		id: string,
		payload: Partial<{ year: number; semester: number; name: string; startDate: string; endDate: string; isActive: boolean }>
	) {
		await apiClient.request<AcademicTerm>(`/calendar/terms/${id}`, { method: 'PATCH', body: payload });
		await this.loadCalendar();
	}

	async deleteTerm(id: string) {
		await apiClient.request(`/calendar/terms/${id}`, { method: 'DELETE' });
		this.terms = this.terms.filter((term) => term.id !== id);
	}

	async addHoliday(date: string, name: string) {
		await apiClient.request<SchoolHoliday>('/calendar/holidays', { method: 'POST', body: { date, name } });
		await this.loadCalendar();
	}

	async deleteHoliday(id: string) {
		await apiClient.request(`/calendar/holidays/${id}`, { method: 'DELETE' });
		this.holidays = this.holidays.filter((holiday) => holiday.id !== id);
	}

	previewPromotion() {
		return apiClient.request<PromotionPreview>('/calendar/promote/preview');
	}

	runPromotion(academicYear: number) {
		return apiClient.request<{ promotedCount: number; graduatedCount: number; createdRooms: string[] }>('/calendar/promote', {
			method: 'POST',
			body: { academicYear }
		});
	}
}

export const academicStore = new AcademicStore();
