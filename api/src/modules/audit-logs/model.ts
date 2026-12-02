import { t } from 'elysia';

export const AuditLogModel = {
	listQuery: t.Object({
		/** Action prefix, e.g. "attendance" or "student" (see AUDIT_CATEGORIES). */
		category: t.Optional(t.String({ maxLength: 30 })),
		classroomId: t.Optional(t.String({ maxLength: 40 })),
		/** Id of the last entry already shown; returns the next older page. */
		before: t.Optional(t.String({ maxLength: 40 }))
	})
};

export type ListAuditLogQuery = (typeof AuditLogModel.listQuery)['static'];
