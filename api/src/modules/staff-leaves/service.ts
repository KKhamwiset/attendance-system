import type { Prisma, StaffLeaveType } from '../../generated/prisma/client';
import { prisma, toDateKey, toDbDate, toDbDateRange } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { requireAdmin, requireUser, type AuthUser } from '../../shared/auth';
import { writeAuditLog } from '../../shared/audit';
import { formatThaiDate } from '../../shared/format';

export const STAFF_LEAVE_TYPE_LABELS: Record<StaffLeaveType, string> = {
	SICK: 'ลาป่วย',
	PERSONAL: 'ลากิจ',
	OFFICIAL: 'ไปราชการ',
	OTHER: 'ลาอื่นๆ'
};

const leaveInclude = { teacher: { select: { id: true, name: true } } } as const;
type StaffLeaveRow = Prisma.StaffLeaveGetPayload<{ include: typeof leaveInclude }>;

/** Monday = 1 ... Friday = 5 (the timetable's numbering); 0 or 6 on weekends. */
export const weekdayOf = (date: Date) => date.getUTCDay();

/** The school days (Mon–Fri) a leave covers, as timetable weekdays with how many times each one occurs. */
function weekdayCounts(start: Date, end: Date) {
	const counts = new Map<number, number>();
	for (let day = new Date(start); day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
		const weekday = weekdayOf(day);
		if (weekday >= 1 && weekday <= 5) {
			counts.set(weekday, (counts.get(weekday) ?? 0) + 1);
		}
	}
	return counts;
}

function formatSpan(start: Date, end: Date) {
	return toDateKey(start) === toDateKey(end) ? formatThaiDate(start) : `${formatThaiDate(start)} – ${formatThaiDate(end)}`;
}

async function toDtos(rows: StaffLeaveRow[]) {
	const teacherIds = [...new Set(rows.map((row) => row.teacherId))];
	const slots = teacherIds.length
		? await prisma.scheduleSlot.findMany({ where: { teacherId: { in: teacherIds } }, select: { teacherId: true, day: true } })
		: [];
	return rows.map((row) => {
		const counts = weekdayCounts(row.startDate, row.endDate);
		const affectedPeriods = slots
			.filter((slot) => slot.teacherId === row.teacherId)
			.reduce((sum, slot) => sum + (counts.get(slot.day) ?? 0), 0);
		return {
			id: row.id,
			teacherId: row.teacherId,
			teacherName: row.teacher.name,
			type: row.type,
			startDate: toDateKey(row.startDate),
			endDate: toDateKey(row.endDate),
			reason: row.reason,
			status: row.status,
			reviewedByName: row.reviewedByName,
			reviewNote: row.reviewNote,
			reviewedAt: row.reviewedAt?.toISOString() ?? null,
			createdAt: row.createdAt.toISOString(),
			/** Timetable periods this leave takes the teacher away from (the substitutes it will need). */
			affectedPeriods
		};
	});
}

export abstract class StaffLeaveService {
	static async list(user: AuthUser | null, query: { status?: 'PENDING' | 'APPROVED' | 'REJECTED'; date?: string }) {
		const signedInUser = requireUser(user);
		const where: Prisma.StaffLeaveWhereInput = {};
		if (signedInUser.role !== 'ADMIN') {
			where.teacherId = signedInUser.teacherId ?? '';
		}
		if (query.status) {
			where.status = query.status;
		}
		if (query.date) {
			const date = toDbDate(query.date);
			where.startDate = { lte: date };
			where.endDate = { gte: date };
		}
		const rows = await prisma.staffLeave.findMany({ where, include: leaveInclude, orderBy: { createdAt: 'desc' }, take: 200 });
		return toDtos(rows);
	}

	static async create(
		user: AuthUser | null,
		body: { teacherId?: string; type: StaffLeaveType; startDate: string; endDate: string; reason: string }
	) {
		const actor = requireUser(user);
		const { from, to } = toDbDateRange(body.startDate, body.endDate, 60);
		const reason = body.reason.trim();
		if (!reason) {
			throw new HttpError(400, 'กรุณาระบุเหตุผลการลา');
		}
		// A teacher files their own leave; the admin may file one for any teacher, and it counts as approved.
		const isAdmin = actor.role === 'ADMIN';
		const teacherId = isAdmin ? body.teacherId : actor.teacherId;
		if (!teacherId) {
			throw new HttpError(400, 'กรุณาเลือกครู');
		}
		const teacher = await prisma.teacher.findUnique({ where: { id: teacherId }, select: { id: true, name: true } });
		if (!teacher) {
			throw new HttpError(404, 'ไม่พบครู');
		}
		const overlapping = await prisma.staffLeave.count({
			where: { teacherId, status: { not: 'REJECTED' }, startDate: { lte: to }, endDate: { gte: from } }
		});
		if (overlapping) {
			throw new HttpError(409, 'มีใบลาในช่วงวันนี้อยู่แล้ว');
		}

		const now = new Date();
		const row = await prisma.$transaction(async (transaction) => {
			const created = await transaction.staffLeave.create({
				data: {
					teacherId,
					type: body.type,
					startDate: from,
					endDate: to,
					reason,
					status: isAdmin ? 'APPROVED' : 'PENDING',
					reviewedById: isAdmin ? actor.id : null,
					reviewedByName: isAdmin ? actor.name : null,
					reviewedAt: isAdmin ? now : null
				},
				include: leaveInclude
			});
			await writeAuditLog(
				actor,
				{
					action: 'staff_leave.create',
					summary: `ยื่น${STAFF_LEAVE_TYPE_LABELS[body.type]} ${teacher.name} (${formatSpan(from, to)})${isAdmin ? ' และอนุมัติแล้ว' : ''}`,
					details: { staffLeaveId: created.id }
				},
				transaction
			);
			return created;
		});
		return (await toDtos([row]))[0]!;
	}

	static async review(user: AuthUser | null, id: string, body: { status: 'APPROVED' | 'REJECTED'; reviewNote?: string | null }) {
		const actor = requireAdmin(user);
		const existing = await prisma.staffLeave.findUnique({ where: { id }, include: leaveInclude });
		if (!existing) {
			throw new HttpError(404, 'ไม่พบใบลา');
		}
		const reviewNote = body.reviewNote?.trim() || null;
		const row = await prisma.$transaction(async (transaction) => {
			const updated = await transaction.staffLeave.update({
				where: { id },
				data: { status: body.status, reviewNote, reviewedById: actor.id, reviewedByName: actor.name, reviewedAt: new Date() },
				include: leaveInclude
			});
			await writeAuditLog(
				actor,
				{
					action: 'staff_leave.review',
					summary: `${body.status === 'APPROVED' ? 'อนุมัติ' : 'ไม่อนุมัติ'}${STAFF_LEAVE_TYPE_LABELS[existing.type]} ${existing.teacher.name} (${formatSpan(existing.startDate, existing.endDate)})`,
					details: { staffLeaveId: id, status: body.status, reviewNote }
				},
				transaction
			);
			return updated;
		});
		return (await toDtos([row]))[0]!;
	}

	static async remove(user: AuthUser | null, id: string) {
		const actor = requireUser(user);
		const existing = await prisma.staffLeave.findUnique({ where: { id }, include: leaveInclude });
		if (!existing) {
			throw new HttpError(404, 'ไม่พบใบลา');
		}
		if (actor.role !== 'ADMIN') {
			if (existing.teacherId !== actor.teacherId) {
				throw new HttpError(403, 'ลบได้เฉพาะใบลาของตัวเอง');
			}
			if (existing.status !== 'PENDING') {
				throw new HttpError(400, 'ใบลาที่พิจารณาแล้วลบเองไม่ได้ — ติดต่อฝ่ายบุคคล');
			}
		}
		await prisma.$transaction(async (transaction) => {
			await transaction.staffLeave.delete({ where: { id } });
			await writeAuditLog(
				actor,
				{
					action: 'staff_leave.delete',
					summary: `ลบใบ${STAFF_LEAVE_TYPE_LABELS[existing.type]} ${existing.teacher.name} (${formatSpan(existing.startDate, existing.endDate)})`,
					details: { staffLeaveId: id }
				},
				transaction
			);
		});
		return { ok: true };
	}
}
