import { prisma } from '../../shared/db';
import { HttpError, requireManage, type AuthUser } from '../../shared/auth';
import { classroomInclude, toClassroomDto } from '../../shared/mappers';
import type { CreateClassroomInput, UpdateClassroomInput } from './model';

export abstract class ClassroomService {
	static async create(data: CreateClassroomInput) {
		const { homeroomTeacherIds, ...classroomFields } = data;
		const classroom = await prisma.classroom.create({
			data: { ...classroomFields, homeroomTeachers: { connect: homeroomTeacherIds.map((id) => ({ id })) } },
			include: classroomInclude
		});
		return toClassroomDto(classroom);
	}

	static async update(user: AuthUser | null, id: string, data: UpdateClassroomInput) {
		const signedInUser = await requireManage(user, id);
		const { homeroomTeacherIds, ...classroomFields } = data;
		if (homeroomTeacherIds && signedInUser.role !== 'ADMIN') throw new HttpError(403, 'เฉพาะผู้ดูแลระบบที่กำหนดครูประจำชั้นได้');
		const classroom = await prisma.classroom.update({
			where: { id },
			data: {
				...classroomFields,
				...(homeroomTeacherIds && { homeroomTeachers: { set: homeroomTeacherIds.map((teacherId) => ({ id: teacherId })) } })
			},
			include: classroomInclude
		});
		return toClassroomDto(classroom);
	}

	static async remove(id: string) {
		await prisma.classroom.delete({ where: { id } });
		return { ok: true };
	}
}
