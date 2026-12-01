import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/auth';

const DEFAULT_SCHOOL_NAME = 'โรงเรียนตัวอย่างวิทยา';
const ALLOWED_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export abstract class SchoolService {
	static async getInfo() {
		const school = await prisma.school.findFirst({
			select: { id: true, name: true, logoMimeType: true }
		});
		return {
			name: school?.name ?? DEFAULT_SCHOOL_NAME,
			hasLogo: Boolean(school?.logoMimeType)
		};
	}

	static async updateName(rawName: string) {
		const name = rawName.trim();
		if (!name) throw new HttpError(400, 'กรุณากรอกชื่อโรงเรียน');

		const existing = await prisma.school.findFirst({ select: { id: true, logoMimeType: true } });
		const school = existing
			? await prisma.school.update({ where: { id: existing.id }, data: { name }, select: { name: true, logoMimeType: true } })
			: await prisma.school.create({ data: { name }, select: { name: true, logoMimeType: true } });

		return { name: school.name, hasLogo: Boolean(school.logoMimeType) };
	}

	static async getLogo() {
		const school = await prisma.school.findFirst({
			select: { logo: true, logoMimeType: true }
		});
		if (!school?.logo || !school.logoMimeType) {
			throw new HttpError(404, 'ยังไม่มีโลโก้โรงเรียน');
		}
		return {
			bytes: new Uint8Array(school.logo),
			mimeType: school.logoMimeType
		};
	}

	static async uploadLogo(file: File) {
		if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
			throw new HttpError(400, 'รองรับเฉพาะไฟล์ PNG, JPG หรือ WebP');
		}
		const bytes = new Uint8Array(await file.arrayBuffer());
		const existing = await prisma.school.findFirst({ select: { id: true } });

		if (existing) {
			await prisma.school.update({
				where: { id: existing.id },
				data: { logo: bytes, logoMimeType: file.type }
			});
		} else {
			await prisma.school.create({
				data: { name: DEFAULT_SCHOOL_NAME, logo: bytes, logoMimeType: file.type }
			});
		}
		return { ok: true };
	}

	static async removeLogo() {
		const existing = await prisma.school.findFirst({ select: { id: true } });
		if (existing) {
			await prisma.school.update({
				where: { id: existing.id },
				data: { logo: null, logoMimeType: null }
			});
		}
		return { ok: true };
	}
}
