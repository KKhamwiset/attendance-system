// Shape DB rows into the JSON the web app expects.
import type { AttendanceStatus } from './generated/prisma/client';
import { dateKey } from './db';

export const teacherDto = (t: { id: string; name: string; user?: { email: string } | null }, full: boolean) => ({
	id: t.id,
	name: t.name,
	email: full ? (t.user?.email ?? '') : ''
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
	recordedBy: { teacher: { name: string } | null } | null;
	records: { studentId: string; status: AttendanceStatus }[];
}) => ({
	id: s.id,
	classroomId: s.classroomId,
	date: dateKey(s.date),
	period: s.period,
	subjectCode: s.subjectCode,
	recordedBy: s.recordedBy ? (s.recordedBy.teacher?.name ?? 'ผู้ดูแลระบบ') : null,
	updatedAt: s.updatedAt.toISOString(),
	records: Object.fromEntries(s.records.map((r) => [r.studentId, toStatus(r.status)])) as Record<string, Status>
});
