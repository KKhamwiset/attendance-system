import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import { normalizeSubjectCode } from '../../shared/schemas';
import { PeriodService } from '../periods/service';
import type { ImportPeriodsInput, ImportStudentsInput, ImportSubjectsInput } from './model';

// Excel import (admin). The browser parses the sheet; rows arrive already mapped.
// All-or-nothing: any invalid row -> 400 listing the rows, nothing written. Upserts, never deletes.
export abstract class ImportService {
	static async importPeriods(actor: AuditActor, rows: ImportPeriodsInput['rows']) {
		const existingPeriods = await prisma.period.findMany();
		const existingNumbers = new Set(existingPeriods.map((period) => period.number));
		// The imported rows replace the times of those periods; periods not in the file keep theirs.
		const imported = new Map(rows.map((row) => [row.number, row]));
		PeriodService.assertValidPeriods([...existingPeriods.filter((period) => !imported.has(period.number)), ...imported.values()]);
		const updatedCount = rows.filter((row) => existingNumbers.has(row.number)).length;
		await prisma.$transaction(async (transaction) => {
			for (const row of rows)
				await transaction.period.upsert({
					where: { number: row.number },
					create: { number: row.number, start: row.start, end: row.end },
					update: { start: row.start, end: row.end }
				});
			await writeAuditLog(
				actor,
				{ action: 'import.periods', summary: `นำเข้าคาบเรียนจาก Excel: เพิ่ม ${rows.length - updatedCount} · อัปเดต ${updatedCount}` },
				transaction
			);
		});
		return { created: rows.length - updatedCount, updated: updatedCount };
	}

	static async importStudents(actor: AuditActor, rows: ImportStudentsInput['rows']) {
		const classroomIds = new Set((await prisma.classroom.findMany({ select: { id: true } })).map((classroom) => classroom.id));
		const errors: string[] = [];
		const lineByCode = new Map<string, number>();
		rows.forEach((row, index) => {
			const line = row.line ?? index + 1;
			const rowLabel = `แถว ${line}`;
			if (!classroomIds.has(row.classroomId)) {
				errors.push(`${rowLabel}: ไม่พบห้อง`);
			}
			if (!row.code.trim() || !row.firstName.trim() || !row.lastName.trim()) {
				errors.push(`${rowLabel}: ข้อมูลไม่ครบ`);
			}
			const firstLine = lineByCode.get(row.code.trim());
			if (firstLine !== undefined) {
				errors.push(`${rowLabel}: รหัสนักเรียนซ้ำกับแถว ${firstLine}`);
			}
			lineByCode.set(row.code.trim(), line);
		});
		if (errors.length) {
			throw new HttpError(400, errors.slice(0, 20).join('\n'));
		}

		const existingCodes = new Set(
			(await prisma.student.findMany({ where: { code: { in: [...lineByCode.keys()] } }, select: { code: true } })).map(
				(student) => student.code
			)
		);
		const updatedCount = rows.filter((row) => existingCodes.has(row.code.trim())).length;
		await prisma.$transaction(
			async (transaction) => {
				for (const row of rows) {
					const studentFields = {
						classroomId: row.classroomId,
						number: row.number,
						prefix: row.prefix.trim(),
						firstName: row.firstName.trim(),
						lastName: row.lastName.trim()
					};
					await transaction.student.upsert({
						where: { code: row.code.trim() },
						create: { code: row.code.trim(), ...studentFields },
						update: studentFields
					});
				}
				await writeAuditLog(
					actor,
					{ action: 'import.students', summary: `นำเข้านักเรียนจาก Excel: เพิ่ม ${rows.length - updatedCount} · อัปเดต ${updatedCount}` },
					transaction
				);
			},
			{ timeout: 60_000 }
		);
		return { created: rows.length - updatedCount, updated: updatedCount };
	}

	static async importSubjects(actor: AuditActor, inputRows: ImportSubjectsInput['rows']) {
		const errors: string[] = [];
		const lineByKey = new Map<string, number>();
		const rows = inputRows.map((row, index) => ({
			...row,
			code: normalizeSubjectCode(row.code),
			name: row.name.trim(),
			line: row.line ?? index + 1
		}));
		for (const row of rows) {
			if (!row.code || !row.name) {
				errors.push(`แถว ${row.line}: ข้อมูลไม่ครบ`);
			}
			const gradeAndCode = `${row.grade}|${row.code}`;
			const firstLine = lineByKey.get(gradeAndCode);
			if (firstLine !== undefined) {
				errors.push(`แถว ${row.line}: รหัสวิชาซ้ำกับแถว ${firstLine} ในระดับชั้นเดียวกัน`);
			}
			lineByKey.set(gradeAndCode, row.line);
		}
		if (errors.length) {
			throw new HttpError(400, errors.slice(0, 20).join('\n'));
		}

		const existingKeys = new Set(
			(await prisma.subject.findMany({ select: { grade: true, code: true } })).map((subject) => `${subject.grade}|${subject.code}`)
		);
		const updatedCount = rows.filter((row) => existingKeys.has(`${row.grade}|${row.code}`)).length;
		await prisma.$transaction(
			async (transaction) => {
				for (const row of rows)
					await transaction.subject.upsert({
						where: { grade_code: { grade: row.grade, code: row.code } },
						create: { grade: row.grade, code: row.code, name: row.name },
						update: { name: row.name }
					});
				await writeAuditLog(
					actor,
					{ action: 'import.subjects', summary: `นำเข้ารายวิชาจาก Excel: เพิ่ม ${rows.length - updatedCount} · อัปเดต ${updatedCount}` },
					transaction
				);
			},
			{ timeout: 60_000 }
		);
		return { created: rows.length - updatedCount, updated: updatedCount };
	}
}
