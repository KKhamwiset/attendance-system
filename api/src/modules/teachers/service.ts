import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { PIN_PATTERN, PIN_FORMAT_MESSAGE } from '../../shared/auth';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import { readImageUpload } from '../../shared/images';
import { teacherSelect, toTeacherDto } from '../../shared/mappers';
import type { CreateTeacherInput, UpdateTeacherInput } from './model';

const classroomNames = async (ids: string[]) =>
	(await prisma.classroom.findMany({ where: { id: { in: ids } }, select: { name: true }, orderBy: { name: 'asc' } }))
		.map((classroom) => classroom.name)
		.join(', ') || '–';

export abstract class TeacherService {
	static async create(actor: AuditActor, data: CreateTeacherInput) {
		if (!PIN_PATTERN.test(data.pin)) {
			throw new HttpError(400, PIN_FORMAT_MESSAGE);
		}
		const pinHash = await Bun.password.hash(data.pin);
		const createdTeacher = await prisma.$transaction(async (transaction) => {
			const teacher = await transaction.teacher.create({
				data: { name: data.name, pinHash, homerooms: { connect: data.homeroomClassroomIds.map((id) => ({ id })) } },
				select: teacherSelect
			});
			const homerooms = data.homeroomClassroomIds.length ? ` · ครูประจำชั้น ${await classroomNames(data.homeroomClassroomIds)}` : '';
			await writeAuditLog(actor, { action: 'teacher.create', summary: `เพิ่มครู ${teacher.name}${homerooms}`, details: { teacherId: teacher.id } }, transaction);
			return teacher;
		});
		return toTeacherDto(createdTeacher, true);
	}

	static async update(actor: AuditActor, id: string, data: UpdateTeacherInput) {
		const before = await prisma.teacher.findUniqueOrThrow({ where: { id }, select: { name: true, homerooms: { select: { id: true } } } });
		const updatedTeacher = await prisma.$transaction(async (transaction) => {
			const teacher = await transaction.teacher.update({
				where: { id },
				data: {
					...(data.name && { name: data.name }),
					...(data.homeroomClassroomIds && { homerooms: { set: data.homeroomClassroomIds.map((classroomId) => ({ id: classroomId })) } })
				},
				select: { ...teacherSelect, homerooms: { select: { id: true } } }
			});
			const changes: string[] = [];
			if (before.name !== teacher.name) {
				changes.push(`ชื่อ ${before.name} → ${teacher.name}`);
			}
			const beforeIds = before.homerooms.map((room) => room.id).sort();
			const afterIds = teacher.homerooms.map((room) => room.id).sort();
			if (beforeIds.join() !== afterIds.join()) {
				changes.push(`ห้องประจำชั้น ${await classroomNames(beforeIds)} → ${await classroomNames(afterIds)}`);
			}
			if (changes.length) {
				await writeAuditLog(
					actor,
					{ action: 'teacher.update', summary: `แก้ข้อมูลครู ${before.name}: ${changes.join(' · ')}`, details: { teacherId: id, changes } },
					transaction
				);
			}
			return teacher;
		});
		return toTeacherDto(updatedTeacher, true);
	}

	// Admin sets a new PIN: clears any lockout and signs the teacher out of every device.
	static async setPin(actor: AuditActor, id: string, pin: string) {
		if (!PIN_PATTERN.test(pin)) {
			throw new HttpError(400, PIN_FORMAT_MESSAGE);
		}
		const pinHash = await Bun.password.hash(pin);
		const updatedTeacher = await prisma.$transaction(async (transaction) => {
			const teacher = await transaction.teacher.update({
				where: { id },
				data: { pinHash, pinFailedCount: 0, pinLockedUntil: null },
				select: teacherSelect
			});
			await writeAuditLog(actor, { action: 'teacher.pin_reset', summary: `ตั้ง PIN ใหม่ให้ครู ${teacher.name}`, details: { teacherId: id } }, transaction);
			return teacher;
		});
		return toTeacherDto(updatedTeacher, true);
	}

	static async uploadAvatar(id: string, file: File) {
		const { bytes, mimeType } = await readImageUpload(file);
		const updatedTeacher = await prisma.teacher.update({
			where: { id },
			data: { avatar: bytes, avatarMimeType: mimeType },
			select: teacherSelect
		});
		return toTeacherDto(updatedTeacher, true);
	}

	static async removeAvatar(id: string) {
		const updatedTeacher = await prisma.teacher.update({
			where: { id },
			data: { avatar: null, avatarMimeType: null },
			select: teacherSelect
		});
		return toTeacherDto(updatedTeacher, true);
	}

	static async remove(actor: AuditActor, id: string) {
		await prisma.$transaction(async (transaction) => {
			// Slots get teacherId = null and sessions recordedBy = null; the log keeps the name.
			const teacher = await transaction.teacher.delete({ where: { id }, select: { name: true } });
			await writeAuditLog(actor, { action: 'teacher.delete', summary: `ลบครู ${teacher.name}`, details: { teacherId: id } }, transaction);
		});
		return { ok: true };
	}
}
