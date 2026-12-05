import { prisma } from '../../shared/db';
import { studentAccountSelect, toStudentUser, type AuthUser } from '../../shared/auth';
import { writeAuditLog } from '../../shared/audit';
import { HttpError } from '../../shared/errors';
import { normalizeNickname } from '../../shared/format';
import { readImageUpload } from '../../shared/images';

/** A student's own change to their profile, logged so the homeroom teacher can see who changed what. */
const logStudentChange = (user: AuthUser, change: string) =>
	writeAuditLog(user, {
		action: 'student.update',
		summary: `${user.name} ${change}`,
		classroomId: user.classroomId,
		details: { studentId: user.id, changes: [change] }
	});

export abstract class ProfileService {
	static async updateOwnName(user: AuthUser, rawName: string): Promise<AuthUser> {
		const name = rawName.trim();
		if (!name) {
			throw new HttpError(400, 'กรุณากรอกชื่อ');
		}

		if (user.role === 'ADMIN') {
			const updated = await prisma.user.update({
				where: { id: user.id },
				data: { name },
				select: { id: true, name: true, email: true, avatarMimeType: true }
			});
			return {
				id: updated.id,
				role: 'ADMIN',
				teacherId: null,
				name: updated.name,
				email: updated.email,
				hasAvatar: Boolean(updated.avatarMimeType)
			};
		}

		if (user.role === 'STUDENT') {
			// A student's real name is on official reports; they choose a nickname instead.
			throw new HttpError(403, 'ชื่อจริงแก้ได้โดยครูที่ปรึกษา — ตั้งชื่อเล่นได้ที่หน้าโปรไฟล์');
		}
		// Teacher names show as "เช็คโดย" on reports, so only the admin renames teachers (PATCH /teachers/:id).
		throw new HttpError(403, 'ชื่อครูแก้ได้โดยผู้ดูแลระบบเท่านั้น');
	}

	static async updateOwnNickname(user: AuthUser, rawNickname: string): Promise<AuthUser> {
		if (user.role !== 'STUDENT') {
			throw new HttpError(403, 'ชื่อเล่นมีเฉพาะบัญชีนักเรียน');
		}
		const nickname = normalizeNickname(rawNickname);
		const updated = await prisma.student.update({ where: { id: user.id }, data: { nickname }, select: studentAccountSelect });
		if (nickname !== (user.nickname ?? null)) {
			await logStudentChange(user, `เปลี่ยนชื่อเล่น ${user.nickname || '–'} → ${nickname || '–'}`);
		}
		return toStudentUser(updated);
	}

	static async uploadOwnAvatar(user: AuthUser, file: File): Promise<AuthUser> {
		const { bytes, mimeType } = await readImageUpload(file);

		if (user.role === 'ADMIN') {
			await prisma.user.update({
				where: { id: user.id },
				data: { avatar: bytes, avatarMimeType: mimeType },
				select: { id: true }
			});
		} else if (user.role === 'STUDENT') {
			await prisma.student.update({ where: { id: user.id }, data: { avatar: bytes, avatarMimeType: mimeType }, select: { id: true } });
			await logStudentChange(user, 'เปลี่ยนรูปโปรไฟล์');
		} else {
			await prisma.teacher.update({
				where: { id: user.id },
				data: { avatar: bytes, avatarMimeType: mimeType },
				select: { id: true }
			});
		}
		return { ...user, hasAvatar: true };
	}

	static async removeOwnAvatar(user: AuthUser): Promise<AuthUser> {
		if (user.role === 'ADMIN') {
			await prisma.user.update({
				where: { id: user.id },
				data: { avatar: null, avatarMimeType: null },
				select: { id: true }
			});
		} else if (user.role === 'STUDENT') {
			await prisma.student.update({ where: { id: user.id }, data: { avatar: null, avatarMimeType: null }, select: { id: true } });
			await logStudentChange(user, 'ลบรูปโปรไฟล์');
		} else {
			await prisma.teacher.update({
				where: { id: user.id },
				data: { avatar: null, avatarMimeType: null },
				select: { id: true }
			});
		}
		return { ...user, hasAvatar: false };
	}

	static async getAdminAvatar(id: string) {
		const admin = await prisma.user.findUnique({
			where: { id },
			select: { avatar: true, avatarMimeType: true }
		});
		if (!admin?.avatar || !admin.avatarMimeType) {
			throw new HttpError(404, 'ยังไม่มีรูปโปรไฟล์');
		}
		return { bytes: new Uint8Array(admin.avatar), mimeType: admin.avatarMimeType };
	}

	static async getTeacherAvatar(id: string) {
		const teacher = await prisma.teacher.findUnique({
			where: { id },
			select: { avatar: true, avatarMimeType: true }
		});
		if (!teacher?.avatar || !teacher.avatarMimeType) {
			throw new HttpError(404, 'ยังไม่มีรูปโปรไฟล์');
		}
		return { bytes: new Uint8Array(teacher.avatar), mimeType: teacher.avatarMimeType };
	}

	static async getStudentAvatar(id: string) {
		const student = await prisma.student.findUnique({
			where: { id },
			select: { avatar: true, avatarMimeType: true }
		});
		if (!student?.avatar || !student.avatarMimeType) {
			throw new HttpError(404, 'ยังไม่มีรูปโปรไฟล์');
		}
		return { bytes: new Uint8Array(student.avatar), mimeType: student.avatarMimeType };
	}
}
