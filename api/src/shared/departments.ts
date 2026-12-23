import type { AuthUser } from './auth';
import { HttpError } from './errors';

export type DepartmentCode = 'ACADEMIC' | 'PERSONNEL' | 'BUDGET' | 'GENERAL';

export const DEPARTMENT_LABELS: Record<DepartmentCode, string> = {
	ACADEMIC: 'บริหารงานวิชาการ',
	PERSONNEL: 'บริหารงานบุคคล',
	BUDGET: 'บริหารงานแผนและงบประมาณ',
	GENERAL: 'บริหารทั่วไป'
};

/**
 * Which ฝ่าย may use each school-wide feature. Every teacher keeps the everyday work (attendance, their own homeroom,
 * leave of their own room, behavior points, own face) whatever their ฝ่าย; these are the extra, school-wide views.
 * The admin always passes. Keep in step with web/src/lib/utils/departments.ts.
 */
export const DEPARTMENT_ACCESS = {
	/** นักเรียนเสี่ยง มส. for the whole school (others see only the rooms they are homeroom teacher of). */
	atRiskSchoolWide: ['ACADEMIC', 'GENERAL'],
	/** The gate face-scan kiosk and the list of who arrived today. */
	gateScan: ['GENERAL']
} as const satisfies Record<string, readonly DepartmentCode[]>;

export type DepartmentFeature = keyof typeof DEPARTMENT_ACCESS;

export function canUseFeature(user: AuthUser, feature: DepartmentFeature) {
	if (user.role === 'ADMIN') {
		return true;
	}
	if (user.role !== 'TEACHER') {
		return false;
	}
	const allowed: readonly DepartmentCode[] = DEPARTMENT_ACCESS[feature];
	return (user.departments ?? []).some((department) => allowed.includes(department));
}

export function requireFeature(user: AuthUser, feature: DepartmentFeature) {
	if (!canUseFeature(user, feature)) {
		const names = DEPARTMENT_ACCESS[feature].map((department) => `ฝ่าย${DEPARTMENT_LABELS[department]}`).join(' หรือ ');
		throw new HttpError(403, `เฉพาะครู${names} หรือผู้ดูแลระบบ`);
	}
	return user;
}
