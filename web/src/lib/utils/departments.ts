import type { Department } from '#lib/types.js';

/** The school's 4 ฝ่าย in the order the school lists them. */
export const DEPARTMENTS: Department[] = ['ACADEMIC', 'PERSONNEL', 'BUDGET', 'GENERAL'];

export const DEPARTMENT_LABELS: Record<Department, string> = {
	ACADEMIC: 'บริหารงานวิชาการ',
	PERSONNEL: 'บริหารงานบุคคล',
	BUDGET: 'บริหารงานแผนและงบประมาณ',
	GENERAL: 'บริหารทั่วไป'
};

/** Short names for badges in tight table rows. */
export const DEPARTMENT_SHORT_LABELS: Record<Department, string> = {
	ACADEMIC: 'วิชาการ',
	PERSONNEL: 'บุคคล',
	BUDGET: 'แผนและงบฯ',
	GENERAL: 'ทั่วไป'
};
