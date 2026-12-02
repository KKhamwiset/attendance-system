import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import { normalizeSubjectCode } from '../../shared/schemas';
import { PeriodService } from '../periods/service';
import type { ImportClassroomsInput, ImportPeriodsInput, ImportStudentsInput, ImportSubjectsInput } from './model';

const TEACHER_PREFIXES = ['ว่าที่ร้อยตรี', 'นางสาว', 'นาย', 'นาง', 'ดร.', 'ผศ.', 'ครู', 'Miss', 'Mrs.', 'Mr.', 'Ms.'];

function cleanWhitespace(text: string) {
	return text.trim().replace(/\s+/g, ' ');
}

function normalizeTeacherKey(rawName: string) {
	let normalized = cleanWhitespace(rawName);
	for (const prefix of TEACHER_PREFIXES) {
		if (normalized.startsWith(prefix)) {
			normalized = normalized.slice(prefix.length).trim();
			break;
		}
	}
	return normalized.toLowerCase();
}

function cleanSkippedLines(skipped?: string[]) {
	return (skipped ?? []).map(cleanWhitespace).filter(Boolean);
}

// Excel import (admin). The browser parses the sheet; rows arrive already mapped.
// All-or-nothing: any invalid row -> 400 listing the rows, nothing written. Upserts, never deletes.
export abstract class ImportService {
	static async importPeriods(actor: AuditActor, rows: ImportPeriodsInput['rows'], skipped?: string[]) {
		const existingPeriods = await prisma.period.findMany();
		const existingNumbers = new Set(existingPeriods.map((period) => period.number));
		// The imported rows replace the times of those periods; periods not in the file keep theirs.
		const imported = new Map(rows.map((row) => [row.number, row]));
		PeriodService.assertValidPeriods([...existingPeriods.filter((period) => !imported.has(period.number)), ...imported.values()]);
		const updatedCount = rows.filter((row) => existingNumbers.has(row.number)).length;
		const skippedLines = cleanSkippedLines(skipped);
		await prisma.$transaction(async (transaction) => {
			for (const row of rows)
				await transaction.period.upsert({
					where: { number: row.number },
					create: { number: row.number, start: row.start, end: row.end },
					update: { start: row.start, end: row.end }
				});
			await writeAuditLog(
				actor,
				{
					action: 'import.periods',
					summary: `นำเข้าคาบเรียนจาก Excel: เพิ่ม ${rows.length - updatedCount} · อัปเดต ${updatedCount}${skippedLines.length ? ` · ข้าม ${skippedLines.length}` : ''}`,
					...(skippedLines.length ? { details: { changes: skippedLines } } : {})
				},
				transaction
			);
		});
		return { created: rows.length - updatedCount, updated: updatedCount };
	}

	static async importStudents(actor: AuditActor, rows: ImportStudentsInput['rows'], skipped?: string[]) {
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
		const skippedLines = cleanSkippedLines(skipped);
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
					{
						action: 'import.students',
						summary: `นำเข้านักเรียนจาก Excel: เพิ่ม ${rows.length - updatedCount} · อัปเดต ${updatedCount}${skippedLines.length ? ` · ข้าม ${skippedLines.length}` : ''}`,
						...(skippedLines.length ? { details: { changes: skippedLines } } : {})
					},
					transaction
				);
			},
			{ timeout: 60_000 }
		);
		return { created: rows.length - updatedCount, updated: updatedCount };
	}

	static async importSubjects(actor: AuditActor, inputRows: ImportSubjectsInput['rows'], skipped?: string[]) {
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
		const skippedLines = cleanSkippedLines(skipped);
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
					{
						action: 'import.subjects',
						summary: `นำเข้ารายวิชาจาก Excel: เพิ่ม ${rows.length - updatedCount} · อัปเดต ${updatedCount}${skippedLines.length ? ` · ข้าม ${skippedLines.length}` : ''}`,
						...(skippedLines.length ? { details: { changes: skippedLines } } : {})
					},
					transaction
				);
			},
			{ timeout: 60_000 }
		);
		return { created: rows.length - updatedCount, updated: updatedCount };
	}

	static async importClassrooms(actor: AuditActor, inputClassrooms: ImportClassroomsInput['classrooms'], skipped?: string[]) {
		const errors: string[] = [];
		const seenRoomNames = new Set<string>();
		const seenStudentByCode = new Map<string, string>();
		const allStudentCodes = new Set<string>();

		const normalizedClassrooms = inputClassrooms.map((classroom, roomIndex) => {
			const name = cleanWhitespace(classroom.name);
			const roomLabel = name || `ห้องที่ ${roomIndex + 1}`;
			if (!name) {
				errors.push(`${roomLabel}: ไม่มีชื่อห้อง`);
			} else if (seenRoomNames.has(name)) {
				errors.push(`ห้อง "${name}" ซ้ำกันในไฟล์`);
			} else {
				seenRoomNames.add(name);
			}

			const teacherNames = (classroom.teacherNames ?? []).map(cleanWhitespace).filter(Boolean);
			const students = classroom.students.map((student, studentIndex) => {
				const line = student.line ?? studentIndex + 1;
				const rowLabel = `${roomLabel} แถว ${line}`;
				const code = student.code.trim();
				const firstName = student.firstName.trim();
				const lastName = student.lastName.trim();
				if (!code || !firstName || !lastName) {
					errors.push(`${rowLabel}: ข้อมูลไม่ครบ`);
				}
				if (code) {
					const previous = seenStudentByCode.get(code);
					if (previous !== undefined) {
						errors.push(`${rowLabel}: รหัสนักเรียนซ้ำกับ ${previous}`);
					} else {
						seenStudentByCode.set(code, rowLabel);
						allStudentCodes.add(code);
					}
				}
				return {
					code,
					number: student.number,
					prefix: student.prefix.trim(),
					firstName,
					lastName
				};
			});

			return {
				name,
				grade: classroom.grade,
				room: cleanWhitespace(classroom.room ?? ''),
				teacherNames,
				students
			};
		});

		if (errors.length) {
			throw new HttpError(400, errors.slice(0, 20).join('\n'));
		}

		const [existingClassrooms, existingTeachers, existingStudents] = await Promise.all([
			prisma.classroom.findMany({ where: { name: { in: [...seenRoomNames] } }, select: { name: true } }),
			prisma.teacher.findMany({ select: { id: true, name: true } }),
			prisma.student.findMany({ where: { code: { in: [...allStudentCodes] } }, select: { code: true } })
		]);

		const existingClassroomNames = new Set(existingClassrooms.map((classroom) => classroom.name));
		const existingStudentCodes = new Set(existingStudents.map((student) => student.code));
		const teacherIdByKey = new Map<string, string>();
		for (const teacher of existingTeachers) {
			const key = normalizeTeacherKey(teacher.name);
			if (key && !teacherIdByKey.has(key)) {
				teacherIdByKey.set(key, teacher.id);
			}
		}

		let classroomsCreated = 0;
		let classroomsUpdated = 0;
		let teachersCreated = 0;
		let studentsCreated = 0;
		let studentsUpdated = 0;

		await prisma.$transaction(
			async (transaction) => {
				for (const entry of normalizedClassrooms) {
					const homeroomTeacherIds: string[] = [];
					const seenTeacherIds = new Set<string>();
					for (const teacherName of entry.teacherNames) {
						const key = normalizeTeacherKey(teacherName);
						if (!key) {
							continue;
						}
						let teacherId = teacherIdByKey.get(key);
						if (!teacherId) {
							const createdTeacher = await transaction.teacher.create({ data: { name: teacherName } });
							teacherId = createdTeacher.id;
							teacherIdByKey.set(key, teacherId);
							teachersCreated++;
						}
						if (!seenTeacherIds.has(teacherId)) {
							seenTeacherIds.add(teacherId);
							homeroomTeacherIds.push(teacherId);
						}
					}

					const isNewClassroom = !existingClassroomNames.has(entry.name);
					const savedClassroom = await transaction.classroom.upsert({
						where: { name: entry.name },
						create: {
							name: entry.name,
							grade: entry.grade,
							room: entry.room || '–',
							...(homeroomTeacherIds.length ? { homeroomTeachers: { connect: homeroomTeacherIds.map((id) => ({ id })) } } : {})
						},
						update: {
							grade: entry.grade,
							...(entry.room ? { room: entry.room } : {}),
							...(homeroomTeacherIds.length ? { homeroomTeachers: { set: homeroomTeacherIds.map((id) => ({ id })) } } : {})
						},
						select: { id: true }
					});

					if (isNewClassroom) {
						classroomsCreated++;
						existingClassroomNames.add(entry.name);
					} else {
						classroomsUpdated++;
					}

					for (const student of entry.students) {
						const studentFields = {
							classroomId: savedClassroom.id,
							number: student.number,
							prefix: student.prefix,
							firstName: student.firstName,
							lastName: student.lastName
						};
						await transaction.student.upsert({
							where: { code: student.code },
							create: { code: student.code, ...studentFields },
							update: studentFields
						});
						if (existingStudentCodes.has(student.code)) {
							studentsUpdated++;
						} else {
							studentsCreated++;
							existingStudentCodes.add(student.code);
						}
					}
				}

				const skippedLines = cleanSkippedLines(skipped);
				const summaryParts = [
					...(classroomsCreated ? [`ห้องใหม่ ${classroomsCreated}`] : []),
					...(teachersCreated ? [`ครูใหม่ ${teachersCreated}`] : []),
					`นักเรียนเพิ่ม ${studentsCreated}`,
					`อัปเดต ${studentsUpdated}`,
					...(skippedLines.length ? [`ข้าม ${skippedLines.length}`] : [])
				];
				await writeAuditLog(
					actor,
					{
						action: 'import.classrooms',
						summary: `นำเข้าห้องเรียนจาก Excel: ${summaryParts.join(' · ')}`,
						...(skippedLines.length ? { details: { changes: skippedLines } } : {})
					},
					transaction
				);
			},
			{ timeout: 60_000 }
		);

		return {
			classroomsCreated,
			classroomsUpdated,
			teachersCreated,
			created: studentsCreated,
			updated: studentsUpdated
		};
	}
}
