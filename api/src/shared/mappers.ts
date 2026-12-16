// Shape DB rows into the JSON the web app expects.
import type { AttendanceStatus } from '../generated/prisma/client';
import { toDateKey } from './db';

export const classroomInclude = { homeroomTeachers: { select: { id: true } } } as const;
export const sessionSelect = {
	id: true,
	classroomId: true,
	date: true,
	period: true,
	subjectCode: true,
	note: true,
	updatedAt: true,
	photoKey: true,
	recordedBy: { select: { name: true } },
	records: { select: { studentId: true, status: true } }
} as const;
export const teacherSelect = {
	id: true,
	name: true,
	pinHash: true,
	pinLockedUntil: true,
	avatarMimeType: true,
	subjects: { select: { id: true } },
	departments: { select: { department: true, isHead: true }, orderBy: { department: 'asc' } }
} as const;
export const studentSelect = {
	id: true,
	code: true,
	number: true,
	prefix: true,
	firstName: true,
	lastName: true,
	classroomId: true,
	avatarMimeType: true
} as const;

/** Staff roster (signed in): adds the nickname. Public reports keep `studentSelect`, so nicknames stay off them. */
export const rosterStudentSelect = { ...studentSelect, nickname: true } as const;

export const toStudentDto = (student: {
	id: string;
	code: string;
	number: number;
	prefix: string;
	firstName: string;
	lastName: string;
	classroomId: string;
	avatarMimeType: string | null;
}) => ({
	id: student.id,
	code: student.code,
	number: student.number,
	prefix: student.prefix,
	firstName: student.firstName,
	lastName: student.lastName,
	classroomId: student.classroomId,
	hasAvatar: Boolean(student.avatarMimeType)
});

export const toRosterStudentDto = (student: Parameters<typeof toStudentDto>[0] & { nickname: string | null }) => ({
	...toStudentDto(student),
	nickname: student.nickname
});

/** Public: id + name + avatar flag (login picker). Admin (`isFull`) also sees PIN state — never the PIN itself. */
export const toTeacherDto = (
	teacher: {
		id: string;
		name: string;
		pinHash: string | null;
		pinLockedUntil: Date | null;
		avatarMimeType: string | null;
		subjects: { id: string }[];
		departments: { department: string; isHead: boolean }[];
	},
	isFull: boolean
) => ({
	id: teacher.id,
	name: teacher.name,
	hasAvatar: Boolean(teacher.avatarMimeType),
	...(isFull && {
		hasPin: !!teacher.pinHash,
		locked: !!teacher.pinLockedUntil && teacher.pinLockedUntil > new Date(),
		subjectIds: teacher.subjects.map((subject) => subject.id),
		departments: teacher.departments.map(({ department, isHead }) => ({ department, isHead }))
	})
});

export const toClassroomDto = (classroom: {
	id: string;
	name: string;
	grade: number;
	room: string;
	timetableUpdatedAt: Date | null;
	homeroomTeachers: { id: string }[];
}) => ({
	id: classroom.id,
	name: classroom.name,
	grade: classroom.grade,
	room: classroom.room,
	timetableUpdatedAt: classroom.timetableUpdatedAt?.toISOString() ?? null,
	homeroomTeacherIds: classroom.homeroomTeachers.map((teacher) => teacher.id)
});

export type Status = 'present' | 'late' | 'absent' | 'leave';
/** DB enum (PRESENT) -> API value (present), and back. */
export const toApiStatus = (status: AttendanceStatus) => status.toLowerCase() as Status;
export const toDbStatus = (status: Status) => status.toUpperCase() as AttendanceStatus;

export const toSessionDto = (
	session: {
		id: string;
		classroomId: string;
		date: Date;
		period: number;
		subjectCode: string;
		note?: string | null;
		updatedAt: Date;
		photoKey?: string | null;
		recordedBy: { name: string } | null;
		records: { studentId: string; status: AttendanceStatus }[];
	},
	includeStaffFields = true
) => ({
	id: session.id,
	classroomId: session.classroomId,
	date: toDateKey(session.date),
	period: session.period,
	subjectCode: session.subjectCode,
	recordedBy: session.recordedBy?.name ?? null,
	updatedAt: session.updatedAt.toISOString(),
	...(includeStaffFields ? { hasPhoto: Boolean(session.photoKey), note: session.note ?? null } : {}),
	records: Object.fromEntries(session.records.map((record) => [record.studentId, toApiStatus(record.status)])) as Record<string, Status>
});
