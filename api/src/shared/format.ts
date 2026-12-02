/** Wording shared by audit-log summaries. */

/** 2026-12-02 -> "2 ธ.ค. 2569" (dates are stored at UTC midnight). */
export const formatThaiDate = (date: Date) =>
	date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const studentFullName = (student: { prefix: string; firstName: string; lastName: string }) =>
	`${student.prefix}${student.firstName} ${student.lastName}`;
