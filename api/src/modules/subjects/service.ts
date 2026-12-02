import { prisma } from '../../shared/db';
import { normalizeSubjectCode } from '../../shared/schemas';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import type { CreateSubjectInput, UpdateSubjectInput } from './model';

export abstract class SubjectService {
	static list() {
		return prisma.subject.findMany({ orderBy: [{ grade: 'asc' }, { code: 'asc' }] });
	}

	static create(actor: AuditActor, data: CreateSubjectInput) {
		return prisma.$transaction(async (transaction) => {
			const subject = await transaction.subject.create({
				data: { grade: data.grade, code: normalizeSubjectCode(data.code), name: data.name.trim() }
			});
			await writeAuditLog(actor, { action: 'subject.create', summary: `เพิ่มวิชา ${subject.code} ${subject.name} (ม.${subject.grade})` }, transaction);
			return subject;
		});
	}

	static update(actor: AuditActor, id: string, data: UpdateSubjectInput) {
		return prisma.$transaction(async (transaction) => {
			const before = await transaction.subject.findUniqueOrThrow({ where: { id } });
			const subject = await transaction.subject.update({
				where: { id },
				data: { ...(data.code && { code: normalizeSubjectCode(data.code) }), ...(data.name && { name: data.name.trim() }) }
			});
			if (before.code !== subject.code || before.name !== subject.name) {
				await writeAuditLog(
					actor,
					{ action: 'subject.update', summary: `แก้วิชา ม.${subject.grade}: ${before.code} ${before.name} → ${subject.code} ${subject.name}` },
					transaction
				);
			}
			return subject;
		});
	}

	static async remove(actor: AuditActor, id: string) {
		await prisma.$transaction(async (transaction) => {
			const subject = await transaction.subject.delete({ where: { id } });
			await writeAuditLog(actor, { action: 'subject.delete', summary: `ลบวิชา ${subject.code} ${subject.name} (ม.${subject.grade})` }, transaction);
		});
		return { ok: true };
	}
}
