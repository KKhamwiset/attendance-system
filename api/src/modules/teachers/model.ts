import { t } from 'elysia';

export const DEPARTMENTS = ['ACADEMIC', 'PERSONNEL', 'BUDGET', 'GENERAL'] as const;
export type DepartmentCode = (typeof DEPARTMENTS)[number];
export const DEPARTMENT_LABELS: Record<DepartmentCode, string> = {
	ACADEMIC: 'บริหารงานวิชาการ',
	PERSONNEL: 'บริหารงานบุคคล',
	BUDGET: 'บริหารงานแผนและงบประมาณ',
	GENERAL: 'บริหารทั่วไป'
};

const departmentsBody = t.Array(
	t.Object({
		department: t.UnionEnum(DEPARTMENTS),
		isHead: t.Optional(t.Boolean())
	}),
	{ maxItems: DEPARTMENTS.length }
);

export const TeacherModel = {
	createBody: t.Object({
		name: t.String({ minLength: 1, maxLength: 100 }),
		pin: t.String({ maxLength: 12 }),
		homeroomClassroomIds: t.Array(t.String()),
		subjectIds: t.Optional(t.Array(t.String())),
		departments: t.Optional(departmentsBody)
	}),
	updateBody: t.Object({
		name: t.Optional(t.String({ minLength: 1, maxLength: 100 })),
		homeroomClassroomIds: t.Optional(t.Array(t.String())),
		subjectIds: t.Optional(t.Array(t.String())),
		departments: t.Optional(departmentsBody)
	}),
	setPinBody: t.Object({
		pin: t.String({ maxLength: 12 })
	}),
	uploadAvatarBody: t.Object({
		file: t.File({ maxSize: '2m' })
	})
};

export type CreateTeacherInput = (typeof TeacherModel.createBody)['static'];
export type UpdateTeacherInput = (typeof TeacherModel.updateBody)['static'];
export type DepartmentInput = NonNullable<CreateTeacherInput['departments']>;
