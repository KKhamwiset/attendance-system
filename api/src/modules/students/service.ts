import { prisma } from '../../shared/db';
import { requireManage, type AuthUser } from '../../shared/auth';
import { studentSelect, toStudentDto } from '../../shared/mappers';
import { parseAvatarFile } from '../profile/service';
import type { CreateStudentInput, UpdateStudentInput } from './model';

export abstract class StudentService {
	static async list(classroomId?: string) {
		const students = await prisma.student.findMany({
			where: classroomId ? { classroomId } : undefined,
			select: studentSelect,
			orderBy: [{ classroomId: 'asc' }, { number: 'asc' }]
		});
		return students.map(toStudentDto);
	}

	static async create(user: AuthUser | null, data: CreateStudentInput) {
		await requireManage(user, data.classroomId);
		const created = await prisma.student.create({ data, select: studentSelect });
		return toStudentDto(created);
	}

	static async update(user: AuthUser | null, id: string, data: UpdateStudentInput) {
		const student = await prisma.student.findUniqueOrThrow({ where: { id }, select: { classroomId: true } });
		await requireManage(user, student.classroomId);
		if (data.classroomId && data.classroomId !== student.classroomId) await requireManage(user, data.classroomId);
		const updated = await prisma.student.update({ where: { id }, data, select: studentSelect });
		return toStudentDto(updated);
	}

	static async uploadAvatar(user: AuthUser | null, id: string, file: File) {
		const student = await prisma.student.findUniqueOrThrow({ where: { id }, select: { classroomId: true } });
		await requireManage(user, student.classroomId);
		const { bytes, mimeType } = await parseAvatarFile(file);
		const updated = await prisma.student.update({
			where: { id },
			data: { avatar: bytes, avatarMimeType: mimeType },
			select: studentSelect
		});
		return toStudentDto(updated);
	}

	static async removeAvatar(user: AuthUser | null, id: string) {
		const student = await prisma.student.findUniqueOrThrow({ where: { id }, select: { classroomId: true } });
		await requireManage(user, student.classroomId);
		const updated = await prisma.student.update({
			where: { id },
			data: { avatar: null, avatarMimeType: null },
			select: studentSelect
		});
		return toStudentDto(updated);
	}

	static async remove(user: AuthUser | null, id: string) {
		const student = await prisma.student.findUniqueOrThrow({ where: { id }, select: { classroomId: true } });
		await requireManage(user, student.classroomId);
		await prisma.student.delete({ where: { id } });
		return { ok: true };
	}
}
