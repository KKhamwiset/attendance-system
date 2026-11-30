// Shape DB rows into the JSON the web app expects.
import type { AttendanceStatus } from './generated/prisma/client';

export const teacherDto = (t: { id: string; name: string; subject: string; phone: string; user?: { email: string } | null }, full: boolean) => ({
	id: t.id,
	name: t.name,
	subject: t.subject,
	email: full ? (t.user?.email ?? '') : '',
	phone: full ? t.phone : ''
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
