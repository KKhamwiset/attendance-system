import type { Status, Student } from '#lib/types.js';

export const STATUS: Record<Status, { label: string; shortLabel: string; dotClass: string }> = {
	present: { label: 'มาเรียน', shortLabel: 'มา', dotClass: 'bg-present' },
	late: { label: 'มาสาย', shortLabel: 'สาย', dotClass: 'bg-late' },
	absent: { label: 'ขาดเรียน', shortLabel: 'ขาด', dotClass: 'bg-absent' },
	leave: { label: 'ลา', shortLabel: 'ลา', dotClass: 'bg-leave' }
};

/** Background/text classes for a status cell in report tables. */
export const STATUS_CELL_CLASS: Record<Status, string> = {
	present: 'bg-present-50 text-present-ink',
	late: 'bg-late-50 text-late-ink',
	absent: 'bg-absent-100 text-absent-ink',
	leave: 'bg-leave-50 text-leave-ink'
};

/** Teacher PIN length (must match PIN_PATTERN in api/src/shared/auth.ts). */
export const PIN_LENGTH = 4;

export const HOMEROOM_PERIOD = 0;
export const HOMEROOM_SUBJECT_CODE = 'HOMEROOM';

export const isHomeroomPeriod = (periodNumber: number) => periodNumber === HOMEROOM_PERIOD;

export function formatPeriodLabel(periodNumber: number) {
	if (isHomeroomPeriod(periodNumber)) {
		return 'โฮมรูม';
	}
	return `คาบ ${periodNumber}`;
}

export function formatPeriodShortLabel(periodNumber: number) {
	if (isHomeroomPeriod(periodNumber)) {
		return 'HR';
	}
	return String(periodNumber);
}

export function formatSessionSubject(periodNumber: number, subjectCode: string) {
	if (isHomeroomPeriod(periodNumber) || subjectCode.toUpperCase() === HOMEROOM_SUBJECT_CODE) {
		return 'โฮมรูม';
	}
	return subjectCode;
}

/** Same normalisation as the API: no spaces, Latin letters upper-cased. */
export const normalizeSubjectCode = (code: string) => code.replace(/\s+/g, '').toUpperCase();

export const getFullName = (student: Pick<Student, 'prefix' | 'firstName' | 'lastName'>) =>
	`${student.prefix}${student.firstName} ${student.lastName}`;

export const countStatuses = (statuses: Status[]) => {
	const counts: Record<Status, number> = { present: 0, late: 0, absent: 0, leave: 0 };
	for (const status of statuses) counts[status]++;
	return counts;
};

/** Present + late, as a whole-number percentage of all records (null when there are none). */
export const getAttendanceRate = (counts: Record<Status, number>) => {
	const total = counts.present + counts.late + counts.absent + counts.leave;
	return total ? Math.round(((counts.present + counts.late) / total) * 100) : null;
};

/** A room's building/room text, or '' when none was entered (imports fill a blank one with "-" or "–"). */
export const getRoomLocation = (room: string | null | undefined) => {
	const location = (room ?? '').trim();
	return /^[-–—]*$/.test(location) ? '' : location;
};
