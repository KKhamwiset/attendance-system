import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { requireManage, requireUser, type AuthUser } from '../../shared/auth';
import { writeAuditLog } from '../../shared/audit';
import { normalizeNickname, studentFullName } from '../../shared/format';
import { readImageUpload } from '../../shared/images';
import { rosterStudentSelect, toRosterStudentDto } from '../../shared/mappers';
import type { CreateStudentInput, UpdateStudentInput } from './model';

const FIELD_LABELS = { code: 'รหัส', number: 'เลขที่', prefix: 'คำนำหน้า', firstName: 'ชื่อ', lastName: 'นามสกุล', nickname: 'ชื่อเล่น' } as const;

const classroomName = async (id: string) => (await prisma.classroom.findUnique({ where: { id }, select: { name: true } }))?.name ?? '?';

export abstract class StudentService {
	static async list(classroomId?: string) {
		const students = await prisma.student.findMany({
			where: { status: 'ACTIVE', ...(classroomId ? { classroomId } : {}) },
			select: rosterStudentSelect,
			orderBy: [{ classroomId: 'asc' }, { number: 'asc' }]
		});
		return students.map(toRosterStudentDto);
	}

	static async create(user: AuthUser | null, data: CreateStudentInput) {
		const actor = await requireManage(user, data.classroomId);
		const created = await prisma.$transaction(async (transaction) => {
			const student = await transaction.student.create({ data, select: rosterStudentSelect });
			await writeAuditLog(
				actor,
				{
					action: 'student.create',
					summary: `เพิ่มนักเรียน ${studentFullName(student)} (รหัส ${student.code}) ห้อง ${await classroomName(student.classroomId)}`,
					classroomId: student.classroomId,
					details: { studentId: student.id }
				},
				transaction
			);
			return student;
		});
		return toRosterStudentDto(created);
	}

	static async update(user: AuthUser | null, id: string, data: UpdateStudentInput) {
		requireUser(user); // sign-in is checked before the lookup, so a stranger can't probe which ids exist
		const before = await prisma.student.findUniqueOrThrow({ where: { id }, select: rosterStudentSelect });
		const actor = await requireManage(user, before.classroomId);
		if (data.classroomId && data.classroomId !== before.classroomId) {
			await requireManage(user, data.classroomId);
		}
		if (data.nickname !== undefined) {
			data.nickname = normalizeNickname(data.nickname);
		}
		const updated = await prisma.$transaction(async (transaction) => {
			const student = await transaction.student.update({ where: { id }, data, select: rosterStudentSelect });
			const changes: string[] = (Object.keys(FIELD_LABELS) as (keyof typeof FIELD_LABELS)[])
				.filter((field) => before[field] !== student[field])
				.map((field) => `${FIELD_LABELS[field]} ${before[field] || '–'} → ${student[field] || '–'}`);
			if (before.classroomId !== student.classroomId) {
				changes.push(`ย้ายห้อง ${await classroomName(before.classroomId)} → ${await classroomName(student.classroomId)}`);
			}
			if (changes.length) {
				await writeAuditLog(
					actor,
					{
						action: 'student.update',
						summary: `แก้ข้อมูลนักเรียน ${studentFullName(before)}: ${changes.join(' · ')}`,
						classroomId: student.classroomId,
						details: { studentId: id, changes }
					},
					transaction
				);
			}
			return student;
		});
		return toRosterStudentDto(updated);
	}

	static async uploadAvatar(user: AuthUser | null, id: string, file: File) {
		requireUser(user);
		const student = await prisma.student.findUniqueOrThrow({ where: { id }, select: { classroomId: true } });
		await requireManage(user, student.classroomId);
		const { bytes, mimeType } = await readImageUpload(file);
		const updated = await prisma.student.update({
			where: { id },
			data: { avatar: bytes, avatarMimeType: mimeType },
			select: rosterStudentSelect
		});
		return toRosterStudentDto(updated);
	}

	static async removeAvatar(user: AuthUser | null, id: string) {
		requireUser(user);
		const student = await prisma.student.findUniqueOrThrow({ where: { id }, select: { classroomId: true } });
		await requireManage(user, student.classroomId);
		const updated = await prisma.student.update({
			where: { id },
			data: { avatar: null, avatarMimeType: null },
			select: rosterStudentSelect
		});
		return toRosterStudentDto(updated);
	}

	/** Deleting a student also deletes their attendance history, so only the admin may delete one who has any. */
	static async remove(user: AuthUser | null, id: string) {
		requireUser(user);
		const student = await prisma.student.findUniqueOrThrow({ where: { id }, select: rosterStudentSelect });
		const actor = await requireManage(user, student.classroomId);
		const attendanceCount = await prisma.attendance.count({ where: { studentId: id } });
		if (attendanceCount > 0 && actor.role !== 'ADMIN') {
			throw new HttpError(
				409,
				`${studentFullName(student)} มีประวัติการเช็คชื่อ ${attendanceCount} รายการ ถ้าลบ ประวัติจะหายไปด้วย — ครูที่ปรึกษาลบไม่ได้ ให้ย้ายห้อง หรือติดต่อผู้ดูแลระบบ`
			);
		}
		await prisma.$transaction(async (transaction) => {
			await transaction.student.delete({ where: { id } });
			await writeAuditLog(
				actor,
				{
					action: 'student.delete',
					summary: `ลบนักเรียน ${studentFullName(student)} (รหัส ${student.code}) ห้อง ${await classroomName(student.classroomId)}${attendanceCount ? ` — ประวัติการเช็คชื่อ ${attendanceCount} รายการถูกลบด้วย` : ''}`,
					classroomId: student.classroomId,
					details: { student: toRosterStudentDto(student), deletedAttendanceRecords: attendanceCount }
				},
				transaction
			);
		});
		return { ok: true };
	}
}
