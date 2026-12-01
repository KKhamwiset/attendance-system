// Shape DB rows into the JSON the web app expects.
import type { AttendanceStatus } from '../generated/prisma/client';
import { toDateKey } from './db';

export const classroomInclude = { homeroomTeachers: { select: { id: true } } } as const;
export const sessionInclude = { records: true, recordedBy: { select: { name: true } } } as const;
export const teacherSelect = { id: true, name: true, pinHash: true, pinLockedUntil: true, avatarMimeType: true } as const;

/** Public: id + name + avatar flag (login picker). Admin (`isFull`) also sees PIN state — never the PIN itself. */
export const toTeacherDto = (
	teacher: { id: string; name: string; pinHash: string | null; pinLockedUntil: Date | null; avatarMimeType: string | null },
	isFull: boolean
) => ({
	id: teacher.id,
	name: teacher.name,
	hasAvatar: Boolean(teacher.avatarMimeType),
	...(isFull && { hasPin: !!teacher.pinHash, locked: !!teacher.pinLockedUntil && teacher.pinLockedUntil > new Date() })
});

export const toClassroomDto = (classroom: { id: string; name: string; grade: number; room: string; homeroomTeachers: { id: string }[] }) => ({
	id: classroom.id,
	name: classroom.name,
	grade: classroom.grade,
	room: classroom.room,
	homeroomTeacherIds: classroom.homeroomTeachers.map((teacher) => teacher.id)
});

export type Status = 'present' | 'late' | 'absent' | 'leave';
/** DB enum (PRESENT) -> API value (present), and back. */
export const toApiStatus = (status: AttendanceStatus) => status.toLowerCase() as Status;
export const toDbStatus = (status: Status) => status.toUpperCase() as AttendanceStatus;

export const toSessionDto = (session: {
	id: string;
	classroomId: string;
	date: Date;
	period: number;
	subjectCode: string;
	updatedAt: Date;
	recordedBy: { name: string } | null;
	records: { studentId: string; status: AttendanceStatus }[];
}) => ({
	id: session.id,
	classroomId: session.classroomId,
	date: toDateKey(session.date),
	period: session.period,
	subjectCode: session.subjectCode,
	recordedBy: session.recordedBy?.name ?? null,
	updatedAt: session.updatedAt.toISOString(),
	records: Object.fromEntries(session.records.map((record) => [record.studentId, toApiStatus(record.status)])) as Record<string, Status>
});
