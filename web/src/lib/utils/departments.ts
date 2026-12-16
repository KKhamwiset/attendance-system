import type { AuthUser, Department } from '#lib/types.js';

/** The school's 4 ฝ่าย in the order the school lists them. */
export const DEPARTMENTS: Department[] = ['ACADEMIC', 'PERSONNEL', 'BUDGET', 'GENERAL'];

export const DEPARTMENT_LABELS: Record<Department, string> = {
	ACADEMIC: 'บริหารงานวิชาการ',
	PERSONNEL: 'บริหารงานบุคคล',
	BUDGET: 'บริหารงานแผนและงบประมาณ',
	GENERAL: 'บริหารทั่วไป'
};

/** Names for the side-menu group titles ("ฝ่าย…"): short enough to stay on one line in the rail. */
export const DEPARTMENT_NAV_LABELS: Record<Department, string> = {
	ACADEMIC: 'วิชาการ',
	PERSONNEL: 'บุคคล',
	BUDGET: 'แผนและงบประมาณ',
	GENERAL: 'บริหารทั่วไป'
};

/** Short names for badges in tight table rows. */
export const DEPARTMENT_SHORT_LABELS: Record<Department, string> = {
	ACADEMIC: 'วิชาการ',
	PERSONNEL: 'บุคคล',
	BUDGET: 'แผนและงบฯ',
	GENERAL: 'ทั่วไป'
};

/**
 * Which ฝ่าย may use each school-wide feature (the admin always can). Every teacher keeps the everyday work whatever
 * their ฝ่าย. Mirrors DEPARTMENT_ACCESS in api/src/shared/departments.ts — the API enforces it, this only shapes the menu.
 */
export const DEPARTMENT_ACCESS = {
	/** นักเรียนเสี่ยง มส. for the whole school (other homeroom teachers see only their own rooms). */
	atRiskSchoolWide: ['ACADEMIC', 'GENERAL'],
	/** The gate face-scan kiosk. */
	gateScan: ['GENERAL']
} as const satisfies Record<string, readonly Department[]>;

export type DepartmentFeature = keyof typeof DEPARTMENT_ACCESS;

export function canUseFeature(user: AuthUser | null, feature: DepartmentFeature) {
	if (!user) {
		return false;
	}
	if (user.role === 'ADMIN') {
		return true;
	}
	if (user.role !== 'TEACHER') {
		return false;
	}
	const allowed: readonly Department[] = DEPARTMENT_ACCESS[feature];
	return (user.departments ?? []).some((department) => allowed.includes(department));
}

/** "ครูฝ่ายบริหารงานวิชาการ หรือฝ่ายบริหารทั่วไป" — for a no-access message. */
export const featureAudience = (feature: DepartmentFeature) =>
	`ครู${DEPARTMENT_ACCESS[feature].map((department) => `ฝ่าย${DEPARTMENT_LABELS[department]}`).join(' หรือ')}`;
