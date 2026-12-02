import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import { readImageUpload } from '../../shared/images';

const DEFAULT_SCHOOL_NAME = 'โรงเรียนตัวอย่างวิทยา';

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

	static async updateName(actor: AuditActor, rawName: string) {
		const name = rawName.trim();
		if (!name) throw new HttpError(400, 'กรุณากรอกชื่อโรงเรียน');

		const existing = await prisma.school.findFirst({ select: { id: true, name: true } });
		const school = await prisma.$transaction(async (transaction) => {
			const saved = existing
				? await transaction.school.update({ where: { id: existing.id }, data: { name }, select: { name: true, logoMimeType: true } })
				: await transaction.school.create({ data: { name }, select: { name: true, logoMimeType: true } });
			if (existing?.name !== name)
				await writeAuditLog(actor, { action: 'school.update', summary: `เปลี่ยนชื่อโรงเรียน ${existing?.name ?? DEFAULT_SCHOOL_NAME} → ${name}` }, transaction);
			return saved;
		});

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

	static async uploadLogo(actor: AuditActor, file: File) {
		const { bytes, mimeType } = await readImageUpload(file);
		const existing = await prisma.school.findFirst({ select: { id: true } });
		await prisma.$transaction(async (transaction) => {
			if (existing) await transaction.school.update({ where: { id: existing.id }, data: { logo: bytes, logoMimeType: mimeType } });
			else await transaction.school.create({ data: { name: DEFAULT_SCHOOL_NAME, logo: bytes, logoMimeType: mimeType } });
			await writeAuditLog(actor, { action: 'school.update', summary: 'เปลี่ยนโลโก้โรงเรียน' }, transaction);
		});
		return { ok: true };
	}

	static async removeLogo(actor: AuditActor) {
		const existing = await prisma.school.findFirst({ select: { id: true, logoMimeType: true } });
		if (existing?.logoMimeType) {
			await prisma.$transaction(async (transaction) => {
				await transaction.school.update({ where: { id: existing.id }, data: { logo: null, logoMimeType: null } });
				await writeAuditLog(actor, { action: 'school.update', summary: 'ลบโลโก้โรงเรียน' }, transaction);
			});
		}
		return { ok: true };
	}
}
