import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import { normalizeSubjectCode } from '../../shared/schemas';
import { PeriodService } from '../periods/service';
import type { ImportClassroomsInput, ImportPeriodsInput, ImportSubjectsInput, ImportTeachersInput } from './model';

type StudentRow = { code: string; classroomId: string; number: number; prefix: string; firstName: string; lastName: string };

/**
 * Upsert many students in one query, whatever the count: each column goes in as one array parameter.
 * (One upsert per student was one round trip each, and Prisma's createMany builds a parameter per cell,
 * which took ~40s for 20,000 students; both ran into the transaction timeout.)
 * New rows get a random UUID id: ids are opaque, so they need not match Prisma's cuid() format.
 */
async function writeStudents(transaction: Prisma.TransactionClient, students: StudentRow[]) {
	if (!students.length) {
		return;
	}
	const column = <K extends keyof StudentRow>(key: K) => students.map((student) => student[key]);
	await transaction.$executeRaw`
		INSERT INTO "Student" ("id", "code", "classroomId", "number", "prefix", "firstName", "lastName")
		SELECT * FROM unnest(${students.map(() => crypto.randomUUID())}::text[], ${column('code')}::text[], ${column('classroomId')}::text[], ${column('number')}::int[], ${column('prefix')}::text[], ${column('firstName')}::text[], ${column('lastName')}::text[])
		ON CONFLICT ("code") DO UPDATE SET "classroomId" = EXCLUDED."classroomId", "number" = EXCLUDED."number", "prefix" = EXCLUDED."prefix",
			"firstName" = EXCLUDED."firstName", "lastName" = EXCLUDED."lastName"`;
}

// Keep in sync with normalizeTeacherKey in web/src/lib/utils/teacher-name.ts (the import preview's new / update badge).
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
				// One query whatever the count (same approach as writeStudents).
				await transaction.$executeRaw`
					INSERT INTO "Subject" ("id", "grade", "code", "name")
					SELECT * FROM unnest(${rows.map(() => crypto.randomUUID())}::text[], ${rows.map((row) => row.grade)}::int[], ${rows.map((row) => row.code)}::text[], ${rows.map((row) => row.name)}::text[])
					ON CONFLICT ("grade", "code") DO UPDATE SET "name" = EXCLUDED."name"`;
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

	// Teachers by name, for those the room import never creates (not homeroom advisors). Matched like the room import:
	// the name without its prefix, so "นายสมชาย ใจดี" updates an imported "สมชาย ใจดี". New teachers have no PIN yet.
	static async importTeachers(actor: AuditActor, inputRows: ImportTeachersInput['rows'], skipped?: string[]) {
		const errors: string[] = [];
		const lineByKey = new Map<string, number>();
		const rows = inputRows.map((row, index) => ({
			line: row.line ?? index + 1,
			name: cleanWhitespace(row.name),
			subjectCodes: [...new Set((row.subjectCodes ?? []).map(normalizeSubjectCode).filter(Boolean))]
		}));
		for (const row of rows) {
			const key = normalizeTeacherKey(row.name);
			if (!key) {
				errors.push(`แถว ${row.line}: ไม่มีชื่อครู`);
				continue;
			}
			const firstLine = lineByKey.get(key);
			if (firstLine !== undefined) {
				errors.push(`แถว ${row.line}: ชื่อครูซ้ำกับแถว ${firstLine}`);
			}
			lineByKey.set(key, row.line);
		}

		// A code names the subject in every grade that has it (ว21101 is one subject, but a code may repeat per grade).
		const allCodes = [...new Set(rows.flatMap((row) => row.subjectCodes))];
		const subjects = allCodes.length
			? await prisma.subject.findMany({ where: { code: { in: allCodes } }, select: { id: true, code: true } })
			: [];
		const subjectIdsByCode = new Map<string, string[]>();
		for (const subject of subjects) {
			subjectIdsByCode.set(subject.code, [...(subjectIdsByCode.get(subject.code) ?? []), subject.id]);
		}
		for (const row of rows) {
			const unknownCodes = row.subjectCodes.filter((code) => !subjectIdsByCode.has(code));
			if (unknownCodes.length) {
				errors.push(`แถว ${row.line}: ไม่พบรหัสวิชา ${unknownCodes.join(', ')}`);
			}
		}
		if (errors.length) {
			throw new HttpError(400, errors.slice(0, 20).join('\n'));
		}

		const teacherIdByKey = new Map<string, string>();
		for (const teacher of await prisma.teacher.findMany({ select: { id: true, name: true } })) {
			const key = normalizeTeacherKey(teacher.name);
			if (key && !teacherIdByKey.has(key)) {
				teacherIdByKey.set(key, teacher.id);
			}
		}
		const updatedCount = rows.filter((row) => teacherIdByKey.has(normalizeTeacherKey(row.name))).length;
		const skippedLines = cleanSkippedLines(skipped);
		await prisma.$transaction(
			async (transaction) => {
				for (const row of rows) {
					const subjectIds = row.subjectCodes.flatMap((code) => subjectIdsByCode.get(code)!).map((id) => ({ id }));
					const teacherId = teacherIdByKey.get(normalizeTeacherKey(row.name));
					if (teacherId) {
						await transaction.teacher.update({
							where: { id: teacherId },
							data: { name: row.name, ...(subjectIds.length ? { subjects: { set: subjectIds } } : {}) }
						});
					} else {
						await transaction.teacher.create({
							data: { name: row.name, ...(subjectIds.length ? { subjects: { connect: subjectIds } } : {}) }
						});
					}
				}
				await writeAuditLog(
					actor,
					{
						action: 'import.teachers',
						summary: `นำเข้าครูจาก Excel: เพิ่ม ${rows.length - updatedCount} · อัปเดต ${updatedCount}${skippedLines.length ? ` · ข้าม ${skippedLines.length}` : ''}`,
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
		const studentRows: StudentRow[] = [];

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
						studentRows.push({ ...student, classroomId: savedClassroom.id });
					}
				}
				await writeStudents(transaction, studentRows);
				studentsUpdated = studentRows.filter((student) => existingStudentCodes.has(student.code)).length;
				studentsCreated = studentRows.length - studentsUpdated;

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
