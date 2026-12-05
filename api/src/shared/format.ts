/** Wording shared by audit-log summaries. */

export const HOMEROOM_PERIOD = 0;
export const HOMEROOM_SUBJECT_CODE = 'HOMEROOM';

export function formatPeriodLabel(period: number) {
	if (period === HOMEROOM_PERIOD) {
		return 'โฮมรูม';
	}
	return `คาบ ${period}`;
}

/** 2026-12-02 -> "2 ธ.ค. 2569" (dates are stored at UTC midnight). */
export const formatThaiDate = (date: Date) =>
	date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** A nickname as stored: trimmed, inner spaces collapsed, empty -> null. */
export const normalizeNickname = (raw: string | null | undefined) => raw?.trim().replace(/\s+/g, ' ') || null;

export const studentFullName = (student: { prefix: string; firstName: string; lastName: string }) =>
	`${student.prefix}${student.firstName} ${student.lastName}`;
