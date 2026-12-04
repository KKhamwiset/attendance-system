// Turn spreadsheet rows (from read-excel-file) into student / subject rows for the import API.
// Pure functions: no app state, so they can be tested on their own.

import { joinTeacherName, normalizeTeacherKey } from './teacher-name';

export type Cell = string | number | boolean | Date | null;
export type Sheet = Cell[][];
export type ExcelSheet = { sheet: string; data: Sheet };
export type ExcelFile = ExcelSheet[];

// ---------- headers ----------

/** Header text compared without spaces, dashes, dots, underscores, slashes, brackets; lower-case. */
const normalizeHeader = (value: Cell) =>
	String(value ?? '')
		.toLowerCase()
		.replace(/[\s\-._/()]+/g, '');

const STUDENT_COLUMN_ALIASES = {
	number: ['เลขที่', 'ที่', 'ลำดับ', 'ลำดับที่', 'no', 'number'],
	code: ['รหัส', 'รหัสนักเรียน', 'เลขประจำตัว', 'เลขประจำตัวนักเรียน', 'code', 'studentid', 'studentcode', 'id'],
	prefix: ['คำนำหน้า', 'คำนำหน้าชื่อ', 'prefix', 'title'],
	firstName: ['ชื่อ', 'firstname', 'name'],
	lastName: ['นามสกุล', 'สกุล', 'lastname', 'surname'],
	fullName: ['ชื่อสกุล', 'ชื่อนามสกุล', 'fullname'],
	remark: ["หมายเหตุ"]
} as const;

const SUBJECT_COLUMN_ALIASES = {
	grade: ['ระดับชั้น', 'ชั้น', 'ระดับ', 'grade', 'level'],
	code: ['รหัสวิชา', 'รหัส', 'code', 'subjectcode'],
	name: ['ชื่อวิชา', 'วิชา', 'รายวิชา', 'name', 'subject', 'subjectname']
} as const;

const ROOM_DETAIL_ALIAS = {
	room: ['ชั้น', 'ห้อง', 'มัธยมศึกษา', 'ประถมศึกษา'],
	teachers: ['ครู', 'ครูประจำชั้น', 'ครูที่ปรึกษา']
}


type ColumnIndexes<ColumnKey extends string> = Partial<Record<ColumnKey, number>>;
type RowIndexes<RowKey extends string> = Partial<Record<RowKey, number>>;

/** Find the header row in the first 15 rows: the row matching the most known column names (at least 2). */
function findHeaderRow<ColumnKey extends string>(sheet: Sheet, columnAliases: Record<ColumnKey, readonly string[]>) {
	let bestMatch: { rowIndex: number; columnIndexes: ColumnIndexes<ColumnKey>; matchCount: number } | null = null;
	for (let rowIndex = 0; rowIndex < Math.min(sheet.length, 15); rowIndex++) {
		const columnIndexes: ColumnIndexes<ColumnKey> = {};
		let matchCount = 0;
		sheet[rowIndex]!.forEach((cell, columnIndex) => {
			const header = normalizeHeader(cell);
			if (!header) {
				return;
			}
			for (const columnKey of Object.keys(columnAliases) as ColumnKey[])
				if (columnIndexes[columnKey] === undefined && columnAliases[columnKey].includes(header)) {
					columnIndexes[columnKey] = columnIndex;
					matchCount++;
					break;
				}
		});
		if (matchCount >= 2 && (!bestMatch || matchCount > bestMatch.matchCount)) {
			bestMatch = { rowIndex, columnIndexes, matchCount };
		}
	}
	return bestMatch;
}

// ---------- values ----------

const toText = (value: Cell | undefined) =>
	(value === null || value === undefined ? '' : value instanceof Date ? value.toISOString().slice(0, 10) : String(value)).trim();

/** Codes typed as numbers in Excel come back as numbers: 66001 -> "66001" (no ".0"). */
const toCodeText = (value: Cell | undefined) => (typeof value === 'number' ? String(Math.round(value)) : toText(value));

const isBlankRow = (rowCells: Cell[]) => rowCells.every((cell) => toText(cell) === '');

/** "ม.4/1", "ม 4/1", "ม4/1", "4/1" -> "ม.4/1"; anything else just loses its spaces. */
export function normalizeRoomName(roomName: string) {
	const compactName = roomName.replace(/\s+/g, '');
	const match = compactName.match(/^(?:ม\.?)?(\d+)\/(\d+)$/);
	return match ? `ม.${match[1]}/${match[2]}` : compactName;
}

/** "ม.4", "4", "ม 4", "มัธยมศึกษาปีที่ 4", 4 -> 4 (1–6), otherwise null. */
export function parseGrade(value: Cell | undefined): number | null {
	const match = toText(value).match(/[1-6]/);
	return match ? Number(match[0]) : null;
}
/** Longest first so "นางสาว" wins over "นาง". */
const NAME_PREFIXES = ['เด็กชาย', 'เด็กหญิง', 'นางสาว', 'ด.ช.', 'ด.ญ.', 'ดช.', 'ดญ.', 'นาย', 'นาง', 'Miss', 'Mrs.', 'Mr.', 'Ms.'];

/** "นางสาวพิมพ์ชนก ทองดี" -> { prefix: "นางสาว", firstName: "พิมพ์ชนก", lastName: "ทองดี" }. */
export function splitThaiName(fullName: string) {
	let remaining = fullName.trim().replace(/\s+/g, ' ');
	let prefix = '';
	for (const candidate of NAME_PREFIXES)
		if (remaining.startsWith(candidate)) {
			prefix = candidate;
			remaining = remaining.slice(candidate.length).trim();
			break;
		}
	const [firstName = '', ...lastNameParts] = remaining.split(' ');
	return { prefix, firstName, lastName: lastNameParts.join(' ') };
}

// ---------- students ----------

export interface StudentImportRow {
	/** Spreadsheet row number (1-based), for messages. */
	line: number;
	roomName?: string;
	classroomId?: string;
	number: number;
	code: string;
	prefix: string;
	firstName: string;
	lastName: string;
	remark?: string;
	status: 'new' | 'update' | 'move' | 'error';
	errors: string[];
}

export function parseRoomAndTeacher(sheet: Sheet,): {
	roomName: string, teachers: string[], error?: string;
} {
	let data = sheet.slice(0, 15)
	let room = '';
	let teachers: string[] = [];
	let teacherText = '';
	data.forEach((row) => {
		const rfound = row.find((cell) => {
			return ROOM_DETAIL_ALIAS.room.some((word) => toText(cell).includes(word));
		});
		const tfound = row.find((cell) => {
			return ROOM_DETAIL_ALIAS.teachers.some((word) => toText(cell).includes(word))
		});
		if (!room && rfound) {
			const match = toText(rfound).match(/\d+\/\d+/);
			if (match) {
				room = normalizeRoomName(match[0]);
			}
		}
		if (!teacherText && tfound) {
			teacherText = toText(tfound);
			teachers = teacherText.split(/\d+\.\s*/).slice(1).map((s) => s.trim()).filter(Boolean)
		}
	});

	return {
		roomName: room,
		teachers: teachers,
	}
}


export function parseStudentData(
	sheet: Sheet,
	existingStudents: { code: string; classroomId: string }[],
	classroomId?: string
): { rows: StudentImportRow[]; headerRowIndex?: number; error?: string } {
	const header = findHeaderRow(sheet, STUDENT_COLUMN_ALIASES);
	if (!header) {
		return { rows: [], error: 'ไม่พบหัวตาราง — ต้องมีคอลัมน์อย่างน้อย รหัสนักเรียน, ชื่อ (หรือ ชื่อ-สกุล)' };
	}
	const columns = header.columnIndexes;
	if (columns.code === undefined) {
		return { rows: [], error: 'ไม่พบคอลัมน์ "รหัสนักเรียน" หรือ "เลขประจำตัว"' };
	}
	if (columns.firstName === undefined && columns.fullName === undefined) {
		return { rows: [], error: 'ไม่พบคอลัมน์ "ชื่อ" หรือ "ชื่อ-สกุล"' };
	}

	// If "ชื่อ-สกุล" has an empty header right next to it, firstName and lastName may be in two adjacent columns.
	const headerRow = sheet[header.rowIndex] ?? [];
	const adjacentLastNameIndex =
		columns.fullName !== undefined && columns.lastName === undefined && !normalizeHeader(headerRow[columns.fullName + 1] ?? null)
			? columns.fullName + 1
			: undefined;

	const classroomIdByCode = new Map(existingStudents.map((student) => [student.code, student.classroomId]));
	const firstLineByCode = new Map<string, number>();
	const rows: StudentImportRow[] = [];
	let nextNumber = 0;

	for (let rowIndex = header.rowIndex + 1; rowIndex < sheet.length; rowIndex++) {
		const rowCells = sheet[rowIndex]!;
		const getCell = (columnKey: keyof typeof STUDENT_COLUMN_ALIASES) =>
			columns[columnKey] === undefined ? undefined : rowCells[columns[columnKey]!];
		if (isBlankRow(rowCells)) {
			continue;
		}
		const line = rowIndex + 1;
		const errors: string[] = [];

		const code = toCodeText(getCell('code'));
		let prefix = toText(getCell('prefix'));
		let firstName = toText(getCell('firstName'));
		let lastName = toText(getCell('lastName'));
		const fullNameText = toText(getCell('fullName'));
		const adjacentLastNameText = adjacentLastNameIndex === undefined ? '' : toText(rowCells[adjacentLastNameIndex]);

		// Skip footer/summary rows (e.g. "รวม ...", "ลงชื่อ ...") that have no student code or name.
		if (!code && !firstName && !fullNameText && !lastName && !adjacentLastNameText) {
			continue;
		}
		if (!code && rowCells.some((cell) => /^(?:รวม|ลงชื่อ)/.test(toText(cell)))) {
			continue;
		}

		if (!code) {
			errors.push('ไม่มีรหัสนักเรียน');
		} else if (firstLineByCode.has(code)) {
			errors.push(`รหัสซ้ำกับแถว ${firstLineByCode.get(code)}`);
		} else {
			firstLineByCode.set(code, line);
		}

		// Name: separate columns, two adjacent columns under "ชื่อ-สกุล", or one combined "ชื่อ-สกุล" cell.
		if (columns.fullName !== undefined && (!firstName || columns.lastName === undefined)) {
			if (adjacentLastNameText) {
				const splitFirst = splitThaiName(fullNameText);
				if (splitFirst.prefix) {
					prefix ||= splitFirst.prefix;
					firstName = splitFirst.firstName + (splitFirst.lastName ? ` ${splitFirst.lastName}` : '');
				} else {
					firstName = fullNameText;
				}
				lastName = adjacentLastNameText;
			} else {
				const splitName = splitThaiName(fullNameText);
				firstName = splitName.firstName;
				lastName = splitName.lastName;
				prefix ||= splitName.prefix;
			}
		} else if (columns.prefix === undefined) {
			const splitName = splitThaiName(firstName);
			if (splitName.prefix) {
				prefix = splitName.prefix;
				firstName = splitName.firstName + (splitName.lastName ? ` ${splitName.lastName}` : '');
			}
		}
		if (!firstName) {
			errors.push('ไม่มีชื่อ');
		}
		if (!lastName) {
			errors.push('ไม่มีนามสกุล');
		}

		// เลขที่: from the sheet, or counted in file order when the column is missing/empty.
		nextNumber++;
		const numberText = toText(getCell('number'));
		const number = numberText ? Number.parseInt(numberText, 10) : nextNumber;
		if (!Number.isInteger(number) || number < 1) {
			errors.push(`เลขที่ "${numberText}" ไม่ถูกต้อง`);
		}

		const remark = toText(getCell('remark')) || undefined;
		const previousClassroomId = classroomIdByCode.get(code);
		const status: StudentImportRow['status'] = errors.length
			? 'error'
			: previousClassroomId === undefined
				? 'new'
				: !classroomId || previousClassroomId === classroomId
					? 'update'
					: 'move';

		rows.push({
			line,
			classroomId,
			number,
			code,
			prefix,
			firstName,
			lastName,
			remark,
			errors,
			status
		});
	}
	return {
		rows,
		headerRowIndex: header.rowIndex,
		error: rows.length ? undefined : 'ไม่มีข้อมูลนักเรียนใต้หัวตาราง'
	};
}

// ---------- subjects ----------

export interface SubjectImportRow {
	line: number;
	grade: number | null;
	code: string;
	name: string;
	status: 'new' | 'update' | 'error';
	errors: string[];
}

const normalizeSubjectCode = (code: string) => code.replace(/\s+/g, '').toUpperCase();

/** `fallbackGrade` is used when the sheet has no grade column (one sheet per grade). */
export function parseSubjects(
	sheet: Sheet,
	existingSubjects: { grade: number; code: string }[],
	fallbackGrade: number
): { rows: SubjectImportRow[]; error?: string; usedFallbackGrade?: boolean } {
	const header = findHeaderRow(sheet, SUBJECT_COLUMN_ALIASES);
	if (!header) {
		return { rows: [], error: 'ไม่พบหัวตาราง — ต้องมีคอลัมน์ รหัสวิชา และ ชื่อวิชา (ดูไฟล์ตัวอย่าง)' };
	}
	const columns = header.columnIndexes;
	if (columns.code === undefined || columns.name === undefined) {
		return { rows: [], error: 'ต้องมีคอลัมน์ "รหัสวิชา" และ "ชื่อวิชา"' };
	}

	const existingKeys = new Set(existingSubjects.map((subject) => `${subject.grade}|${subject.code}`));
	const firstLineByKey = new Map<string, number>();
	const rows: SubjectImportRow[] = [];
	for (let rowIndex = header.rowIndex + 1; rowIndex < sheet.length; rowIndex++) {
		const rowCells = sheet[rowIndex]!;
		if (isBlankRow(rowCells)) {
			continue;
		}
		const line = rowIndex + 1;
		const errors: string[] = [];
		const grade = columns.grade === undefined ? fallbackGrade : parseGrade(rowCells[columns.grade]);
		if (grade === null) {
			errors.push(`ระดับชั้น "${toText(rowCells[columns.grade!])}" ไม่ถูกต้อง (ใช้ ม.1–ม.6)`);
		}
		const code = normalizeSubjectCode(toCodeText(rowCells[columns.code]));
		const name = toText(rowCells[columns.name]);
		if (!code) {
			errors.push('ไม่มีรหัสวิชา');
		}
		if (!name) {
			errors.push('ไม่มีชื่อวิชา');
		}
		const gradeAndCode = `${grade}|${code}`;
		if (code && firstLineByKey.has(gradeAndCode)) {
			errors.push(`รหัสวิชาซ้ำกับแถว ${firstLineByKey.get(gradeAndCode)}`);
		} else {
			firstLineByKey.set(gradeAndCode, line);
		}
		rows.push({ line, grade, code, name, errors, status: errors.length ? 'error' : existingKeys.has(gradeAndCode) ? 'update' : 'new' });
	}
	return { rows, error: rows.length ? undefined : 'ไม่มีข้อมูลรายวิชาใต้หัวตาราง', usedFallbackGrade: columns.grade === undefined };
}

// ---------- teachers ----------

const TEACHER_COLUMN_ALIASES = {
	prefix: ['คำนำหน้า', 'คำนำหน้าชื่อ', 'prefix', 'title'],
	firstName: ['ชื่อ', 'firstname', 'name'],
	lastName: ['นามสกุล', 'สกุล', 'lastname', 'surname'],
	subjects: ['วิชาที่สอน', 'รหัสวิชาที่สอน', 'วิชา', 'รหัสวิชา', 'subjects']
} as const;

export interface TeacherImportRow {
	line: number;
	prefix: string;
	firstName: string;
	lastName: string;
	/** As stored: prefix joined to the first name. */
	name: string;
	subjectCodes: string[];
	status: 'new' | 'update' | 'error';
	errors: string[];
}

/** Prefix, first and last name are required; "วิชาที่สอน" is optional: subject codes split by spaces, commas or new lines. */
export function parseTeachers(
	sheet: Sheet,
	existingTeacherNames: string[],
	existingSubjectCodes: string[]
): { rows: TeacherImportRow[]; error?: string } {
	const header = findHeaderRow(sheet, TEACHER_COLUMN_ALIASES);
	if (!header) {
		return { rows: [], error: 'ไม่พบหัวตาราง — ต้องมีคอลัมน์ คำนำหน้า ชื่อ และ นามสกุล (ดูไฟล์ตัวอย่าง)' };
	}
	const columns = header.columnIndexes;
	if (columns.prefix === undefined || columns.firstName === undefined || columns.lastName === undefined) {
		return { rows: [], error: 'ต้องมีคอลัมน์ "คำนำหน้า" "ชื่อ" และ "นามสกุล" แยกกัน' };
	}

	const existingKeys = new Set(existingTeacherNames.map(normalizeTeacherKey));
	const knownCodes = new Set(existingSubjectCodes);
	const firstLineByKey = new Map<string, number>();
	const rows: TeacherImportRow[] = [];
	for (let rowIndex = header.rowIndex + 1; rowIndex < sheet.length; rowIndex++) {
		const rowCells = sheet[rowIndex]!;
		if (isBlankRow(rowCells)) {
			continue;
		}
		const line = rowIndex + 1;
		const errors: string[] = [];
		const prefix = toText(rowCells[columns.prefix]);
		const firstName = toText(rowCells[columns.firstName]);
		const lastName = toText(rowCells[columns.lastName]);
		if (!prefix) {
			errors.push('ไม่มีคำนำหน้า');
		}
		if (!firstName) {
			errors.push('ไม่มีชื่อ');
		}
		if (!lastName) {
			errors.push('ไม่มีนามสกุล');
		}
		const subjectCodes = [
			...new Set(
				(columns.subjects === undefined ? '' : toCodeText(rowCells[columns.subjects]))
					// a space before a digit stays inside the code, so "ว 21101" is one code like in the subject import
					.split(/[,;、]+|\s+(?=[^\d\s])/)
					.map(normalizeSubjectCode)
					.filter(Boolean)
			)
		];
		const unknownCodes = subjectCodes.filter((code) => !knownCodes.has(code));
		if (unknownCodes.length) {
			errors.push(`ไม่พบรหัสวิชา ${unknownCodes.join(', ')} — นำเข้ารายวิชาก่อน`);
		}
		const name = joinTeacherName({ prefix, firstName, lastName });
		const key = normalizeTeacherKey(name);
		if (firstName && firstLineByKey.has(key)) {
			errors.push(`ชื่อซ้ำกับแถว ${firstLineByKey.get(key)}`);
		} else {
			firstLineByKey.set(key, line);
		}
		rows.push({
			line,
			prefix,
			firstName,
			lastName,
			name,
			subjectCodes,
			errors,
			status: errors.length ? 'error' : existingKeys.has(key) ? 'update' : 'new'
		});
	}
	return { rows, error: rows.length ? undefined : 'ไม่มีรายชื่อครูใต้หัวตาราง' };
}

// ---------- periods ----------

const PERIOD_COLUMN_ALIASES = {
	number: ['คาบ', 'คาบที่', 'period', 'no', 'number'],
	start: ['เริ่ม', 'เวลาเริ่ม', 'start', 'from'],
	end: ['สิ้นสุด', 'เวลาสิ้นสุด', 'ถึง', 'เลิก', 'end', 'to']
} as const;

export interface PeriodImportRow {
	line: number;
	number: number;
	start: string;
	end: string;
	status: 'new' | 'update' | 'error';
	errors: string[];
}

const toTimeText = (hours: number, minutes: number) => `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;

/** Excel time (fraction of a day 0.354..), a Date, or text "8:30" / "08.30" / "8:30:00" -> "08:30"; otherwise null. */
export function parseTime(value: Cell | undefined): string | null {
	if (typeof value === 'number' && value >= 0 && value < 1) {
		const totalMinutes = Math.round(value * 24 * 60);
		return toTimeText(Math.floor(totalMinutes / 60) % 24, totalMinutes % 60);
	}
	if (value instanceof Date) {
		return toTimeText(value.getUTCHours(), value.getUTCMinutes());
	}
	const match = toText(value).match(/^(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?(?:\s*น\.?)?$/);
	if (!match) {
		return null;
	}
	const hours = Number(match[1]);
	const minutes = Number(match[2]);
	return hours < 24 && minutes < 60 ? toTimeText(hours, minutes) : null;
}

export function parsePeriods(sheet: Sheet, existingPeriods: { number: number }[]): { rows: PeriodImportRow[]; error?: string } {
	const header = findHeaderRow(sheet, PERIOD_COLUMN_ALIASES);
	if (!header) {
		return { rows: [], error: 'ไม่พบหัวตาราง — ต้องมีคอลัมน์ คาบ, เวลาเริ่ม, เวลาสิ้นสุด (ดูไฟล์ตัวอย่าง)' };
	}
	const columns = header.columnIndexes;
	if (columns.number === undefined || columns.start === undefined || columns.end === undefined) {
		return { rows: [], error: 'ต้องมีคอลัมน์ "คาบ", "เวลาเริ่ม" และ "เวลาสิ้นสุด"' };
	}

	const existingNumbers = new Set(existingPeriods.map((period) => period.number));
	const firstLineByNumber = new Map<number, number>();
	const rows: PeriodImportRow[] = [];
	for (let rowIndex = header.rowIndex + 1; rowIndex < sheet.length; rowIndex++) {
		const rowCells = sheet[rowIndex]!;
		if (isBlankRow(rowCells)) {
			continue;
		}
		const line = rowIndex + 1;
		const errors: string[] = [];
		const numberText = toText(rowCells[columns.number]);
		const normalizedNumberText = numberText.toLowerCase().replace(/\s+/g, '');
		const number = ['โฮมรูม', 'homeroom', 'hr'].includes(normalizedNumberText) ? 0 : Number.parseInt(numberText, 10);
		if (!Number.isInteger(number) || number < 0 || number > 20) {
			errors.push(`คาบ "${numberText}" ไม่ถูกต้อง (0 = โฮมรูม หรือ 1–20)`);
		} else if (firstLineByNumber.has(number)) {
			errors.push(`คาบซ้ำกับแถว ${firstLineByNumber.get(number)}`);
		} else {
			firstLineByNumber.set(number, line);
		}
		const start = parseTime(rowCells[columns.start]);
		const end = parseTime(rowCells[columns.end]);
		if (!start) {
			errors.push(`เวลาเริ่ม "${toText(rowCells[columns.start])}" ไม่ถูกต้อง (เช่น 08:30)`);
		}
		if (!end) {
			errors.push(`เวลาสิ้นสุด "${toText(rowCells[columns.end])}" ไม่ถูกต้อง (เช่น 09:20)`);
		}
		if (start && end && start >= end) {
			errors.push('เวลาเริ่มต้องก่อนเวลาสิ้นสุด');
		}
		rows.push({ line, number, start: start ?? '', end: end ?? '', errors, status: errors.length ? 'error' : existingNumbers.has(number) ? 'update' : 'new' });
	}
	// Overlaps between valid rows in the file (the server also checks against periods not in the file).
	const validRows = rows.filter((row) => !row.errors.length).sort((first, second) => first.start.localeCompare(second.start));
	for (let index = 1; index < validRows.length; index++) {
		if (validRows[index]!.start < validRows[index - 1]!.end) {
			const previousLabel = validRows[index - 1]!.number === 0 ? 'โฮมรูม' : `คาบ ${validRows[index - 1]!.number}`;
			validRows[index]!.errors.push(`เวลาทับกับ${previousLabel}`);
			validRows[index]!.status = 'error';
		}
	}
	return { rows, error: rows.length ? undefined : 'ไม่มีข้อมูลคาบใต้หัวตาราง' };
}
