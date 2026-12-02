import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { requireManage, type AuthUser } from '../../shared/auth';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import { classroomInclude, toClassroomDto } from '../../shared/mappers';
import type { CreateClassroomInput, UpdateClassroomInput } from './model';

const teacherNames = async (ids: string[]) =>
	(await prisma.teacher.findMany({ where: { id: { in: ids } }, select: { name: true }, orderBy: { name: 'asc' } }))
		.map((teacher) => teacher.name)
		.join(', ') || '–';

export abstract class ClassroomService {
	static async create(actor: AuditActor, data: CreateClassroomInput) {
		const { homeroomTeacherIds, ...classroomFields } = data;
		const classroom = await prisma.$transaction(async (transaction) => {
			const created = await transaction.classroom.create({
				data: { ...classroomFields, homeroomTeachers: { connect: homeroomTeacherIds.map((id) => ({ id })) } },
				include: classroomInclude
			});
			await writeAuditLog(
				actor,
				{ action: 'classroom.create', summary: `เพิ่มห้อง ${created.name} (${created.room})`, classroomId: created.id },
				transaction
			);
			return created;
		});
		return toClassroomDto(classroom);
	}

	static async update(user: AuthUser | null, id: string, data: UpdateClassroomInput) {
		const actor = await requireManage(user, id);
		const { homeroomTeacherIds, ...classroomFields } = data;
		if (homeroomTeacherIds && actor.role !== 'ADMIN') {
			throw new HttpError(403, 'เฉพาะผู้ดูแลระบบที่กำหนดครูประจำชั้นได้');
		}
		const before = await prisma.classroom.findUniqueOrThrow({ where: { id }, include: classroomInclude });
		const classroom = await prisma.$transaction(async (transaction) => {
			const updated = await transaction.classroom.update({
				where: { id },
				data: {
					...classroomFields,
					...(homeroomTeacherIds && { homeroomTeachers: { set: homeroomTeacherIds.map((teacherId) => ({ id: teacherId })) } })
				},
				include: classroomInclude
			});
			const changes: string[] = [];
			if (before.name !== updated.name) {
				changes.push(`ชื่อ ${before.name} → ${updated.name}`);
			}
			if (before.grade !== updated.grade) {
				changes.push(`ระดับชั้น ม.${before.grade} → ม.${updated.grade}`);
			}
			if (before.room !== updated.room) {
				changes.push(`สถานที่ ${before.room} → ${updated.room}`);
			}
			const beforeTeacherIds = before.homeroomTeachers.map((teacher) => teacher.id).sort();
			const afterTeacherIds = updated.homeroomTeachers.map((teacher) => teacher.id).sort();
			if (beforeTeacherIds.join() !== afterTeacherIds.join()) {
				changes.push(`ครูประจำชั้น ${await teacherNames(beforeTeacherIds)} → ${await teacherNames(afterTeacherIds)}`);
			}
			if (changes.length) {
				await writeAuditLog(
					actor,
					{ action: 'classroom.update', summary: `แก้ข้อมูลห้อง ${before.name}: ${changes.join(' · ')}`, classroomId: id, details: { changes } },
					transaction
				);
			}
			return updated;
		});
		return toClassroomDto(classroom);
	}

	/** Also deletes the room's students and every attendance record of it (cascade); the log keeps the counts. */
	static async remove(actor: AuditActor, id: string) {
		const classroom = await prisma.classroom.findUniqueOrThrow({ where: { id } });
		const [studentCount, sessionCount] = await Promise.all([
			prisma.student.count({ where: { classroomId: id } }),
			prisma.attendanceSession.count({ where: { classroomId: id } })
		]);
		await prisma.$transaction(async (transaction) => {
			await transaction.classroom.delete({ where: { id } });
			await writeAuditLog(
				actor,
				{
					action: 'classroom.delete',
					summary: `ลบห้อง ${classroom.name} — นักเรียน ${studentCount} คน และการเช็คชื่อ ${sessionCount} คาบถูกลบด้วย`,
					classroomId: id,
					details: { classroom: { name: classroom.name, grade: classroom.grade, room: classroom.room }, studentCount, sessionCount }
				},
				transaction
			);
		});
		return { ok: true };
	}
}
