import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { AUDIT_CATEGORIES } from '../../shared/audit';
import type { ListAuditLogQuery } from './model';

const PAGE_SIZE = 50;

export abstract class AuditLogService {
	/** Newest first, PAGE_SIZE at a time; `nextCursor` is passed back as `before` to load older entries. */
	static async list({ category, classroomId, before }: ListAuditLogQuery) {
		if (category && !AUDIT_CATEGORIES.includes(category)) {
			throw new HttpError(400, 'ประเภทของบันทึกไม่ถูกต้อง');
		}
		const entries = await prisma.auditLog.findMany({
			where: {
				...(category && { action: { startsWith: `${category}.` } }),
				...(classroomId && { classroomId })
			},
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			take: PAGE_SIZE + 1,
			...(before && { cursor: { id: before }, skip: 1 })
		});
		const hasMore = entries.length > PAGE_SIZE;
		const page = entries.slice(0, PAGE_SIZE);
		return {
			entries: page.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString() })),
			nextCursor: hasMore ? page.at(-1)!.id : null
		};
	}
}
