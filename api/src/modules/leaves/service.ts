import { randomBytes } from 'node:crypto';
import type { LeaveRequestStatus, LeaveType, Prisma } from '../../generated/prisma/client';
import { prisma, toDateKey, toDbDate, toDbDateRange } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { requireManage, requireSignedIn, type AuthUser } from '../../shared/auth';
import { writeAuditLog } from '../../shared/audit';
import { studentSelect, toStudentDto } from '../../shared/mappers';
import { formatThaiDate, studentFullName } from '../../shared/format';
import { readImageUpload } from '../../shared/images';
import { deleteObject, getObject, putObject } from '../../shared/object-storage';
import { LineService } from '../line/service';

const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
	SICK: 'ลาป่วย',
	PERSONAL: 'ลากิจ',
	OTHER: 'ลาอื่นๆ'
};

const MIME_TO_EXT: Record<string, string> = {
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/webp': 'webp'
};

const leaveInclude = {
	student: { select: studentSelect },
	classroom: { select: { id: true, name: true, grade: true, room: true } }
} as const;

type LeaveRow = Prisma.LeaveRequestGetPayload<{ include: typeof leaveInclude }>;

function toLeaveDto(row: LeaveRow) {
	return {
		id: row.id,
		studentId: row.studentId,
		classroomId: row.classroomId,
		student: toStudentDto(row.student),
		classroom: row.classroom,
		type: row.type,
		startDate: toDateKey(row.startDate),
		endDate: toDateKey(row.endDate),
		reason: row.reason,
		hasAttachment: Boolean(row.attachmentKey),
		status: row.status,
		reviewedByRole: row.reviewedByRole,
		reviewedById: row.reviewedById,
		reviewedByName: row.reviewedByName,
		reviewNote: row.reviewNote,
		reviewedAt: row.reviewedAt?.toISOString() ?? null,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString()
	};
}

function formatDateSpan(startKey: string, endKey: string) {
	if (startKey === endKey) {
		return formatThaiDate(toDbDate(startKey));
	}
	return `${formatThaiDate(toDbDate(startKey))} – ${formatThaiDate(toDbDate(endKey))}`;
}

export abstract class LeaveService {
	static async list(user: AuthUser | null, query: { classroomId?: string; status?: LeaveRequestStatus; date?: string }) {
		const signedInUser = requireSignedIn(user);
		const where: Prisma.LeaveRequestWhereInput = {};

		if (signedInUser.role === 'STUDENT') {
			where.studentId = signedInUser.id;
		} else if (query.classroomId) {
			where.classroomId = query.classroomId;
		}

		if (query.status) {
			where.status = query.status;
		}

		if (query.date) {
			const targetDate = toDbDate(query.date);
			where.startDate = { lte: targetDate };
			where.endDate = { gte: targetDate };
		}

		const rows = await prisma.leaveRequest.findMany({
			where,
			include: leaveInclude,
			orderBy: [{ createdAt: 'desc' }],
			take: 200
		});

		return rows.map(toLeaveDto);
	}

	static async create(
		user: AuthUser | null,
		body: {
			studentId?: string;
			type: LeaveType;
			startDate: string;
			endDate: string;
			reason: string;
			autoApprove?: boolean;
		}
	) {
		const signedInUser = requireSignedIn(user);
		const { from: startDate, to: endDate } = toDbDateRange(body.startDate, body.endDate, 30);
		const reason = body.reason.trim();
		if (!reason) {
			throw new HttpError(400, 'กรุณาระบุเหตุผลการลา');
		}

		let studentId = '';
		let autoApproved = false;
		if (signedInUser.role === 'STUDENT') {
			studentId = signedInUser.id;
		} else {
			if (!body.studentId) {
				throw new HttpError(400, 'กรุณาเลือกนักเรียน');
			}
			studentId = body.studentId;
			autoApproved = Boolean(body.autoApprove);
		}

		const student = await prisma.student.findUnique({
			where: { id: studentId },
			select: { ...studentSelect, status: true, classroom: { select: { id: true, name: true } } }
		});
		if (!student || student.status !== 'ACTIVE') {
			throw new HttpError(404, 'ไม่พบนักเรียนที่กำลังศึกษาอยู่');
		}

		if (signedInUser.role !== 'STUDENT') {
			await requireManage(signedInUser, student.classroomId);
		}

		const now = new Date();
		const created = await prisma.$transaction(async (transaction) => {
			const row = await transaction.leaveRequest.create({
				data: {
					studentId: student.id,
					classroomId: student.classroomId,
					type: body.type,
					startDate,
					endDate,
					reason,
					status: autoApproved ? 'APPROVED' : 'PENDING',
					reviewedByRole: autoApproved ? signedInUser.role : null,
					reviewedById: autoApproved ? signedInUser.id : null,
					reviewedByName: autoApproved ? signedInUser.name : null,
					reviewedAt: autoApproved ? now : null
				},
				include: leaveInclude
			});
			await writeAuditLog(
				signedInUser,
				{
					action: 'leave.create',
					summary: `ยื่นใบ${LEAVE_TYPE_LABELS[body.type]} ${studentFullName(student)} ห้อง ${student.classroom.name} (${formatDateSpan(body.startDate, body.endDate)})${autoApproved ? ' · อนุมัติทันที' : ''}`,
					classroomId: student.classroomId,
					details: { leaveId: row.id, studentId: student.id, type: body.type, startDate: body.startDate, endDate: body.endDate }
				},
				transaction
			);
			return row;
		});

		return toLeaveDto(created);
	}

	static async uploadAttachment(user: AuthUser | null, id: string, file: File) {
		const signedInUser = requireSignedIn(user);
		const existing = await prisma.leaveRequest.findUnique({
			where: { id },
			select: { id: true, studentId: true, classroomId: true, status: true, attachmentKey: true }
		});
		if (!existing) {
			throw new HttpError(404, 'ไม่พบใบลา');
		}
		if (signedInUser.role === 'STUDENT') {
			if (existing.studentId !== signedInUser.id) {
				throw new HttpError(403, 'ไม่มีสิทธิ์แนบไฟล์ในใบลานี้');
			}
			if (existing.status !== 'PENDING') {
				throw new HttpError(400, 'แก้ไขไฟล์แนบไม่ได้เมื่อใบลาถูกพิจารณาแล้ว');
			}
		} else {
			await requireManage(signedInUser, existing.classroomId);
		}

		const { bytes, mimeType } = await readImageUpload(file);
		const ext = MIME_TO_EXT[mimeType] ?? 'jpg';
		const nextKey = `leaves/${id}-${randomBytes(6).toString('hex')}.${ext}`;
		await putObject(nextKey, bytes, mimeType);

		const updated = await prisma.leaveRequest.update({
			where: { id },
			data: { attachmentKey: nextKey, attachmentMimeType: mimeType },
			include: leaveInclude
		});

		if (existing.attachmentKey) {
			await deleteObject(existing.attachmentKey);
		}

		return toLeaveDto(updated);
	}

	static async getAttachment(user: AuthUser | null, id: string) {
		const signedInUser = requireSignedIn(user);
		const existing = await prisma.leaveRequest.findUnique({
			where: { id },
			select: { studentId: true, attachmentKey: true, attachmentMimeType: true }
		});
		if (!existing || !existing.attachmentKey || !existing.attachmentMimeType) {
			throw new HttpError(404, 'ไม่พบไฟล์แนบของใบลานี้');
		}
		if (signedInUser.role === 'STUDENT' && existing.studentId !== signedInUser.id) {
			throw new HttpError(403, 'ไม่มีสิทธิ์ดูไฟล์แนบนี้');
		}
		const bytes = await getObject(existing.attachmentKey);
		if (!bytes) {
			throw new HttpError(404, 'ไม่พบไฟล์แนบในที่จัดเก็บ');
		}
		return { bytes, mimeType: existing.attachmentMimeType };
	}

	static async review(user: AuthUser | null, id: string, body: { status: 'APPROVED' | 'REJECTED'; reviewNote?: string | null }) {
		const existing = await prisma.leaveRequest.findUnique({
			where: { id },
			include: leaveInclude
		});
		if (!existing) {
			throw new HttpError(404, 'ไม่พบใบลา');
		}
		const actor = await requireManage(user, existing.classroomId);
		const reviewNote = body.reviewNote?.trim() || null;

		const updated = await prisma.$transaction(async (transaction) => {
			const row = await transaction.leaveRequest.update({
				where: { id },
				data: {
					status: body.status,
					reviewNote,
					reviewedByRole: actor.role,
					reviewedById: actor.id,
					reviewedByName: actor.name,
					reviewedAt: new Date()
				},
				include: leaveInclude
			});
			const actionLabel = body.status === 'APPROVED' ? 'อนุมัติใบลา' : 'ไม่อนุมัติใบลา';
			await writeAuditLog(
				actor,
				{
					action: 'leave.review',
					summary: `${actionLabel} (${LEAVE_TYPE_LABELS[existing.type]}) ${studentFullName(existing.student)} ห้อง ${existing.classroom.name} (${formatDateSpan(toDateKey(existing.startDate), toDateKey(existing.endDate))})`,
					classroomId: existing.classroomId,
					details: { leaveId: id, status: body.status, reviewNote }
				},
				transaction
			);
			return row;
		});

		if (body.status === 'APPROVED') {
			const span = formatDateSpan(toDateKey(existing.startDate), toDateKey(existing.endDate));
			const message = [
				`อนุมัติใบ${LEAVE_TYPE_LABELS[existing.type]} · ห้อง ${existing.classroom.name}`,
				`นักเรียน: ${studentFullName(existing.student)} (เลขที่ ${existing.student.number})`,
				`วันที่ลา: ${span}`,
				`เหตุผล: ${existing.reason}`,
				`อนุมัติโดย: ${actor.name}`
			].join('\n');
			await LineService.notifyClassroomGroups(existing.classroomId, message);
		}

		return toLeaveDto(updated);
	}

	static async remove(user: AuthUser | null, id: string) {
		const signedInUser = requireSignedIn(user);
		const existing = await prisma.leaveRequest.findUnique({
			where: { id },
			include: leaveInclude
		});
		if (!existing) {
			throw new HttpError(404, 'ไม่พบใบลา');
		}
		if (signedInUser.role === 'STUDENT') {
			if (existing.studentId !== signedInUser.id) {
				throw new HttpError(403, 'ไม่มีสิทธิ์ลบใบลานี้');
			}
			if (existing.status !== 'PENDING') {
				throw new HttpError(403, 'ยกเลิกได้เฉพาะคำขอลาที่ยังรอพิจารณา');
			}
		} else {
			await requireManage(signedInUser, existing.classroomId);
		}

		await prisma.$transaction(async (transaction) => {
			await transaction.leaveRequest.delete({ where: { id } });
			await writeAuditLog(
				signedInUser,
				{
					action: 'leave.delete',
					summary: `ลบ/ยกเลิกใบ${LEAVE_TYPE_LABELS[existing.type]} ${studentFullName(existing.student)} ห้อง ${existing.classroom.name}`,
					classroomId: existing.classroomId,
					details: { leaveId: id, studentId: existing.studentId }
				},
				transaction
			);
		});

		if (existing.attachmentKey) {
			await deleteObject(existing.attachmentKey);
		}

		return { ok: true };
	}
}
