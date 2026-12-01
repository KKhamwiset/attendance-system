// Shape DB rows into the JSON the web app expects.
import type { AttendanceStatus } from './generated/prisma/client';
import { dateKey } from './db';

/** Public: id + name (login picker). Admin (`full`) also sees PIN state — never the PIN itself. */
export const teacherDto = (t: { id: string; name: string; pinHash: string | null; pinLockedUntil: Date | null }, full: boolean) => ({
	id: t.id,
	name: t.name,
	...(full && { hasPin: !!t.pinHash, locked: !!t.pinLockedUntil && t.pinLockedUntil > new Date() })
});

export const classroomDto = (c: { id: string; name: string; grade: number; room: string; homeroomTeachers: { id: string }[] }) => ({
	id: c.id,
	name: c.name,
	grade: c.grade,
	room: c.room,
	homeroomTeacherIds: c.homeroomTeachers.map((t) => t.id)
});

export type Status = 'present' | 'late' | 'absent' | 'leave';
export const toStatus = (s: AttendanceStatus) => s.toLowerCase() as Status;
export const fromStatus = (s: Status) => s.toUpperCase() as AttendanceStatus;

export const sessionDto = (s: {
	id: string;
	classroomId: string;
	date: Date;
	period: number;
	subjectCode: string;
	updatedAt: Date;
	recordedBy: { name: string } | null;
	records: { studentId: string; status: AttendanceStatus }[];
}) => ({
	id: s.id,
	classroomId: s.classroomId,
	date: dateKey(s.date),
	period: s.period,
	subjectCode: s.subjectCode,
	recordedBy: s.recordedBy?.name ?? null,
	updatedAt: s.updatedAt.toISOString(),
	records: Object.fromEntries(s.records.map((r) => [r.studentId, toStatus(r.status)])) as Record<string, Status>
});
