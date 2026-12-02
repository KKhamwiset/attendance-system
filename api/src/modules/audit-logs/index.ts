import { Elysia } from 'elysia';
import { auth, requireAdmin } from '../../shared/auth';
import { AuditLogModel } from './model';
import { AuditLogService } from './service';

// Change history (who did what, when): admin only.
export const auditLogController = new Elysia({ prefix: '/audit-logs' })
	.use(auth)
	.get(
		'/',
		({ user, query }) => {
			requireAdmin(user);
			return AuditLogService.list(query);
		},
		{ query: AuditLogModel.listQuery }
	);
