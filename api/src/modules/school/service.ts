import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import { readImageUpload } from '../../shared/images';

const DEFAULT_SCHOOL_NAME = 'โรงเรียนตัวอย่างวิทยา';

/** The school's two pictures share one upload/serve/remove path. */
const IMAGE_FIELDS = {
	logo: { bytesField: 'logo', mimeField: 'logoMimeType', label: 'โลโก้โรงเรียน' },
	background: { bytesField: 'background', mimeField: 'backgroundMimeType', label: 'พื้นหลังหน้าแรก' }
} as const;
export type SchoolImage = keyof typeof IMAGE_FIELDS;

const infoSelect = { name: true, logoMimeType: true, backgroundMimeType: true } as const;
const toInfo = (school: { name: string; logoMimeType: string | null; backgroundMimeType: string | null } | null) => ({
	name: school?.name ?? DEFAULT_SCHOOL_NAME,
	hasLogo: Boolean(school?.logoMimeType),
	hasBackground: Boolean(school?.backgroundMimeType)
});

/**
 * The school is one row with no fixed key, so "find, else create" could make two rows when two first saves overlap.
 * A transaction-scoped advisory lock makes the second save wait and then find the row the first one created.
 */
async function findSchoolLocked(transaction: Prisma.TransactionClient) {
	await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('school-row'))`;
	return transaction.school.findFirst({ select: { id: true, name: true } });
}

export abstract class SchoolService {
	static async getInfo() {
		return toInfo(await prisma.school.findFirst({ select: infoSelect }));
	}

	static async updateName(actor: AuditActor, rawName: string) {
		const name = rawName.trim();
		if (!name) {
			throw new HttpError(400, 'กรุณากรอกชื่อโรงเรียน');
		}

		const school = await prisma.$transaction(async (transaction) => {
			const existing = await findSchoolLocked(transaction);
			const saved = existing
				? await transaction.school.update({ where: { id: existing.id }, data: { name }, select: infoSelect })
				: await transaction.school.create({ data: { name }, select: infoSelect });
			if (existing?.name !== name) {
				await writeAuditLog(actor, { action: 'school.update', summary: `เปลี่ยนชื่อโรงเรียน ${existing?.name ?? DEFAULT_SCHOOL_NAME} → ${name}` }, transaction);
			}
			return saved;
		});

		return toInfo(school);
	}

	static async getImage(kind: SchoolImage) {
		const { bytesField, mimeField, label } = IMAGE_FIELDS[kind];
		const school = await prisma.school.findFirst({ select: { [bytesField]: true, [mimeField]: true } });
		const bytes = school?.[bytesField] as Uint8Array | null | undefined;
		const mimeType = school?.[mimeField] as string | null | undefined;
		if (!bytes || !mimeType) {
			throw new HttpError(404, `ยังไม่มี${label}`);
		}
		return { bytes: new Uint8Array(bytes), mimeType };
	}

	static async uploadImage(actor: AuditActor, kind: SchoolImage, file: File) {
		const { bytesField, mimeField, label } = IMAGE_FIELDS[kind];
		const { bytes, mimeType } = await readImageUpload(file);
		const data = { [bytesField]: bytes, [mimeField]: mimeType };
		await prisma.$transaction(async (transaction) => {
			const existing = await findSchoolLocked(transaction);
			if (existing) {
				await transaction.school.update({ where: { id: existing.id }, data });
			} else {
				await transaction.school.create({ data: { name: DEFAULT_SCHOOL_NAME, ...data } });
			}
			await writeAuditLog(actor, { action: 'school.update', summary: `เปลี่ยน${label}` }, transaction);
		});
		return { ok: true };
	}

	static async removeImage(actor: AuditActor, kind: SchoolImage) {
		const { bytesField, mimeField, label } = IMAGE_FIELDS[kind];
		const existing = await prisma.school.findFirst({ select: { id: true, [mimeField]: true } });
		if (existing?.[mimeField]) {
			await prisma.$transaction(async (transaction) => {
				await transaction.school.update({ where: { id: existing.id }, data: { [bytesField]: null, [mimeField]: null } });
				await writeAuditLog(actor, { action: 'school.update', summary: `ลบ${label}` }, transaction);
			});
		}
		return { ok: true };
	}
}
