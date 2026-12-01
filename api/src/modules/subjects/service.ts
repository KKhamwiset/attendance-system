import { prisma } from '../../shared/db';
import { normalizeSubjectCode } from '../../shared/schemas';
import type { CreateSubjectInput, UpdateSubjectInput } from './model';

export abstract class SubjectService {
	static list() {
		return prisma.subject.findMany({ orderBy: [{ grade: 'asc' }, { code: 'asc' }] });
	}

	static create(data: CreateSubjectInput) {
		return prisma.subject.create({
			data: { grade: data.grade, code: normalizeSubjectCode(data.code), name: data.name.trim() }
		});
	}

	static update(id: string, data: UpdateSubjectInput) {
		return prisma.subject.update({
			where: { id },
			data: { ...(data.code && { code: normalizeSubjectCode(data.code) }), ...(data.name && { name: data.name.trim() }) }
		});
	}

	static async remove(id: string) {
		await prisma.subject.delete({ where: { id } });
		return { ok: true };
	}
}
