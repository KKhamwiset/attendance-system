import { prisma } from '../../shared/db';
import { HttpError, type AuthUser } from '../../shared/auth';

export const ALLOWED_AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export async function parseAvatarFile(file: File) {
	if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
		throw new HttpError(400, 'รองรับเฉพาะไฟล์ PNG, JPG หรือ WebP');
	}
	return {
		bytes: new Uint8Array(await file.arrayBuffer()),
		mimeType: file.type
	};
}

export abstract class ProfileService {
	static async updateOwnName(user: AuthUser, rawName: string): Promise<AuthUser> {
		const name = rawName.trim();
		if (!name) throw new HttpError(400, 'กรุณากรอกชื่อ');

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

		const updated = await prisma.teacher.update({
			where: { id: user.id },
			data: { name },
			select: { id: true, name: true, avatarMimeType: true }
		});
		return {
			id: updated.id,
			role: 'TEACHER',
			teacherId: updated.id,
			name: updated.name,
			email: '',
			hasAvatar: Boolean(updated.avatarMimeType)
		};
	}

	static async uploadOwnAvatar(user: AuthUser, file: File): Promise<AuthUser> {
		const { bytes, mimeType } = await parseAvatarFile(file);

		if (user.role === 'ADMIN') {
			await prisma.user.update({
				where: { id: user.id },
				data: { avatar: bytes, avatarMimeType: mimeType },
				select: { id: true }
			});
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
		if (!admin?.avatar || !admin.avatarMimeType) throw new HttpError(404, 'ยังไม่มีรูปโปรไฟล์');
		return { bytes: new Uint8Array(admin.avatar), mimeType: admin.avatarMimeType };
	}

	static async getTeacherAvatar(id: string) {
		const teacher = await prisma.teacher.findUnique({
			where: { id },
			select: { avatar: true, avatarMimeType: true }
		});
		if (!teacher?.avatar || !teacher.avatarMimeType) throw new HttpError(404, 'ยังไม่มีรูปโปรไฟล์');
		return { bytes: new Uint8Array(teacher.avatar), mimeType: teacher.avatarMimeType };
	}

	static async getStudentAvatar(id: string) {
		const student = await prisma.student.findUnique({
			where: { id },
			select: { avatar: true, avatarMimeType: true }
		});
		if (!student?.avatar || !student.avatarMimeType) throw new HttpError(404, 'ยังไม่มีรูปโปรไฟล์');
		return { bytes: new Uint8Array(student.avatar), mimeType: student.avatarMimeType };
	}
}
