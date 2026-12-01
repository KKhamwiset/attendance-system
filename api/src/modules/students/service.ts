import { prisma } from '../../shared/db';
import { requireManage, type AuthUser } from '../../shared/auth';
import type { CreateStudentInput, UpdateStudentInput } from './model';

export abstract class StudentService {
	static list(classroomId?: string) {
		return prisma.student.findMany({
			where: classroomId ? { classroomId } : undefined,
			orderBy: [{ classroomId: 'asc' }, { number: 'asc' }]
		});
	}

	static async create(user: AuthUser | null, data: CreateStudentInput) {
		await requireManage(user, data.classroomId);
		return prisma.student.create({ data });
	}

	static async update(user: AuthUser | null, id: string, data: UpdateStudentInput) {
		const student = await prisma.student.findUniqueOrThrow({ where: { id } });
		await requireManage(user, student.classroomId);
		if (data.classroomId && data.classroomId !== student.classroomId) await requireManage(user, data.classroomId);
		return prisma.student.update({ where: { id }, data });
	}

	static async remove(user: AuthUser | null, id: string) {
		const student = await prisma.student.findUniqueOrThrow({ where: { id } });
		await requireManage(user, student.classroomId);
		await prisma.student.delete({ where: { id } });
		return { ok: true };
	}
}
