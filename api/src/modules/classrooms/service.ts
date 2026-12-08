import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { requireManage, type AuthUser } from '../../shared/auth';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import { classroomInclude, toClassroomDto } from '../../shared/mappers';
import { splitTimetablePdf } from '../../shared/pdf';
import { deleteObject } from '../../shared/object-storage';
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
			throw new HttpError(403, 'เฉพาะผู้ดูแลระบบที่กำหนดครูที่ปรึกษาได้');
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
				changes.push(`ครูที่ปรึกษา ${await teacherNames(beforeTeacherIds)} → ${await teacherNames(afterTeacherIds)}`);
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

	/**
	 * Also deletes the room's students and every attendance record of it (cascade); the log keeps the counts.
	 * Session photos live in object storage, outside the cascade, so they are deleted after the rows are gone.
	 */
	static async remove(actor: AuditActor, id: string) {
		const classroom = await prisma.classroom.findUniqueOrThrow({ where: { id } });
		const [studentCount, sessionCount, photoSessions, leaveAttachments, behaviorPhotos] = await Promise.all([
			prisma.student.count({ where: { classroomId: id } }),
			prisma.attendanceSession.count({ where: { classroomId: id } }),
			prisma.attendanceSession.findMany({ where: { classroomId: id, photoKey: { not: null } }, select: { photoKey: true } }),
			prisma.leaveRequest.findMany({ where: { classroomId: id, attachmentKey: { not: null } }, select: { attachmentKey: true } }),
			prisma.behaviorRecord.findMany({ where: { classroomId: id, photoKey: { not: null } }, select: { photoKey: true } })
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
		await Promise.all([
			...photoSessions.map((session) => deleteObject(session.photoKey!)),
			...leaveAttachments.map((leave) => deleteObject(leave.attachmentKey!)),
			...behaviorPhotos.map((record) => deleteObject(record.photoKey!))
		]);
		return { ok: true };
	}

	/**
	 * Cut a FET timetable PDF (one room per page, the room name printed on it) into one image per room
	 * and store each on the classroom of that name. Pages for rooms the system lacks are reported, not created.
	 */
	static async importTimetables(actor: AuditActor, file: File) {
		const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());
		if (new TextDecoder().decode(header) !== '%PDF-') {
			throw new HttpError(400, 'ไฟล์นี้ไม่ใช่ PDF');
		}
		const pngByRoom = new Map((await splitTimetablePdf(file)).map((page) => [page.room, page.png]));
		if (!pngByRoom.size) {
			throw new HttpError(400, 'ไม่พบตารางเรียนในไฟล์นี้ — ต้องเป็น PDF ตารางเรียนรายห้องจากโปรแกรม FET ที่มีชื่อห้อง เช่น ม.1/1 ในแต่ละหน้า');
		}
		const classrooms = await prisma.classroom.findMany({
			where: { name: { in: [...pngByRoom.keys()] } },
			select: { id: true, name: true },
			orderBy: { name: 'asc' }
		});
		const updatedAt = new Date();
		if (classrooms.length) {
			// 18 rooms x ~400 KB: more than the default 5 s on a slow link
			await prisma.$transaction(
				async (transaction) => {
					for (const classroom of classrooms) {
						await transaction.classroom.update({
							where: { id: classroom.id },
							data: { timetable: pngByRoom.get(classroom.name)!, timetableUpdatedAt: updatedAt }
						});
					}
					await writeAuditLog(
						actor,
						{ action: 'classroom.update', summary: `อัปเดตตารางเรียน ${classrooms.length} ห้อง: ${classrooms.map((classroom) => classroom.name).join(', ')}` },
						transaction
					);
				},
				{ timeout: 30_000 }
			);
		}
		const updatedNames = new Set(classrooms.map((classroom) => classroom.name));
		return {
			updated: classrooms.map((classroom) => classroom.name),
			unknownRooms: [...pngByRoom.keys()].filter((room) => !updatedNames.has(room)),
			timetableUpdatedAt: updatedAt.toISOString()
		};
	}

	static async removeTimetable(actor: AuditActor, id: string) {
		const classroom = await prisma.classroom.findUniqueOrThrow({ where: { id }, select: { name: true, timetableUpdatedAt: true } });
		if (!classroom.timetableUpdatedAt) {
			throw new HttpError(404, 'ห้องนี้ยังไม่มีตารางเรียน');
		}
		await prisma.$transaction(async (transaction) => {
			await transaction.classroom.update({ where: { id }, data: { timetable: null, timetableUpdatedAt: null } });
			await writeAuditLog(actor, { action: 'classroom.update', summary: `ลบตารางเรียนห้อง ${classroom.name}`, classroomId: id }, transaction);
		});
		return { ok: true };
	}

	static async getTimetable(id: string) {
		const classroom = await prisma.classroom.findUnique({ where: { id }, select: { timetable: true } });
		if (!classroom?.timetable) {
			throw new HttpError(404, 'ห้องนี้ยังไม่มีตารางเรียน');
		}
		return new Uint8Array(classroom.timetable);
	}
}
