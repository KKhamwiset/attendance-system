import type { Prisma } from '../generated/prisma/client';
import { prisma } from './db';
import type { AuthUser } from './auth';

/** Every action the log records. The prefix before the dot is the category the admin log page filters by. */
export const AUDIT_ACTIONS = [
	'attendance.create',
	'attendance.update',
	'student.create',
	'student.update',
	'student.delete',
	'student.promote',
	'classroom.create',
	'classroom.update',
	'classroom.delete',
	'teacher.create',
	'teacher.update',
	'teacher.delete',
	'teacher.pin_reset',
	'subject.create',
	'subject.update',
	'subject.delete',
	'period.save',
	'period.delete',
	'calendar.term_save',
	'calendar.term_delete',
	'calendar.holiday_save',
	'calendar.holiday_delete',
	'leave.create',
	'leave.review',
	'leave.delete',
	'behavior.create',
	'behavior.delete',
	'face.enroll',
	'face.delete',
	'import.students',
	'import.subjects',
	'import.periods',
	'import.teachers',
	'import.classrooms',
	'school.update',
	'staff_leave.create',
	'staff_leave.review',
	'staff_leave.delete',
	'substitution.assign',
	'substitution.remove',
	'budget.project_save',
	'budget.project_delete',
	'budget.expense_create',
	'budget.expense_delete'
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export const AUDIT_CATEGORIES = [...new Set(AUDIT_ACTIONS.map((action) => action.split('.')[0]!))];

export type AuditActor = Pick<AuthUser, 'id' | 'role' | 'name'>;

type Db = Prisma.TransactionClient | typeof prisma;

/** Append one log entry. Pass the transaction client so the entry commits (or rolls back) with the change itself. */
export function writeAuditLog(
	actor: AuditActor,
	entry: { action: AuditAction; summary: string; classroomId?: string | null; details?: Prisma.InputJsonValue },
	db: Db = prisma
) {
	return db.auditLog.create({
		data: {
			actorRole: actor.role,
			actorId: actor.id,
			actorName: actor.name,
			action: entry.action,
			summary: entry.summary,
			classroomId: entry.classroomId ?? null,
			details: entry.details
		}
	});
}
