// Turn spreadsheet rows (from read-excel-file) into student / subject rows for the import API.
// Pure functions: no app state, so they can be tested on their own.

export type Cell = string | number | boolean | Date | null;
export type Sheet = Cell[][];

// ---------- headers ----------

/** Header text compared without spaces, dashes, dots, underscores, slashes, brackets; lower-case. */
const normalizeHeader = (value: Cell) =>
	String(value ?? '')
		.toLowerCase()
		.replace(/[\s\-._/()]+/g, '');

const STUDENT_COLUMN_ALIASES = {
	room: ['ห้อง', 'ห้องเรียน', 'ชั้นห้อง', 'room', 'class', 'classroom'],
	number: ['เลขที่', 'ที่', 'ลำดับ', 'ลำดับที่', 'no', 'number'],
	code: ['รหัส', 'รหัสนักเรียน', 'เลขประจำตัว', 'เลขประจำตัวนักเรียน', 'code', 'studentid', 'studentcode', 'id'],
	prefix: ['คำนำหน้า', 'คำนำหน้าชื่อ', 'prefix', 'title'],
	firstName: ['ชื่อ', 'firstname', 'name'],
	lastName: ['นามสกุล', 'สกุล', 'lastname', 'surname'],
	fullName: ['ชื่อสกุล', 'ชื่อนามสกุล', 'fullname']
} as const;

const SUBJECT_COLUMN_ALIASES = {
	grade: ['ระดับชั้น', 'ชั้น', 'ระดับ', 'grade', 'level'],
	code: ['รหัสวิชา', 'รหัส', 'code', 'subjectcode'],
	name: ['ชื่อวิชา', 'วิชา', 'รายวิชา', 'name', 'subject', 'subjectname']
} as const;

type ColumnIndexes<ColumnKey extends string> = Partial<Record<ColumnKey, number>>;

/** Find the header row in the first 15 rows: the row matching the most known column names (at least 2). */
function findHeaderRow<ColumnKey extends string>(sheet: Sheet, columnAliases: Record<ColumnKey, readonly string[]>) {
	let bestMatch: { rowIndex: number; columnIndexes: ColumnIndexes<ColumnKey>; matchCount: number } | null = null;
	for (let rowIndex = 0; rowIndex < Math.min(sheet.length, 15); rowIndex++) {
		const columnIndexes: ColumnIndexes<ColumnKey> = {};
		let matchCount = 0;
		sheet[rowIndex]!.forEach((cell, columnIndex) => {
			const header = normalizeHeader(cell);
			if (!header) return;
			for (const columnKey of Object.keys(columnAliases) as ColumnKey[])
				if (columnIndexes[columnKey] === undefined && columnAliases[columnKey].includes(header)) {
					columnIndexes[columnKey] = columnIndex;
					matchCount++;
					break;
				}
		});
		if (matchCount >= 2 && (!bestMatch || matchCount > bestMatch.matchCount)) bestMatch = { rowIndex, columnIndexes, matchCount };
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
	roomName: string;
	classroomId?: string;
	number: number;
	code: string;
	prefix: string;
	firstName: string;
	lastName: string;
	status: 'new' | 'update' | 'move' | 'error';
	errors: string[];
}

export function parseStudents(
	sheet: Sheet,
	classrooms: { id: string; name: string }[],
	existingStudents: { code: string; classroomId: string }[]
): { rows: StudentImportRow[]; error?: string } {
	const header = findHeaderRow(sheet, STUDENT_COLUMN_ALIASES);
	if (!header) return { rows: [], error: 'ไม่พบหัวตาราง — ต้องมีคอลัมน์อย่างน้อย ห้อง, รหัสนักเรียน, ชื่อ (ดูไฟล์ตัวอย่าง)' };
	const columns = header.columnIndexes;
	if (columns.room === undefined) return { rows: [], error: 'ไม่พบคอลัมน์ "ห้อง"' };
	if (columns.code === undefined) return { rows: [], error: 'ไม่พบคอลัมน์ "รหัสนักเรียน"' };
	if (columns.firstName === undefined && columns.fullName === undefined) return { rows: [], error: 'ไม่พบคอลัมน์ "ชื่อ" หรือ "ชื่อ-สกุล"' };

	const classroomByName = new Map(classrooms.map((classroom) => [normalizeRoomName(classroom.name), classroom]));
	const classroomIdByCode = new Map(existingStudents.map((student) => [student.code, student.classroomId]));
	const lastNumberByRoom = new Map<string, number>();
	const firstLineByCode = new Map<string, number>();
	const rows: StudentImportRow[] = [];

	for (let rowIndex = header.rowIndex + 1; rowIndex < sheet.length; rowIndex++) {
		const rowCells = sheet[rowIndex]!;
		const getCell = (columnKey: keyof typeof STUDENT_COLUMN_ALIASES) =>
			columns[columnKey] === undefined ? undefined : rowCells[columns[columnKey]!];
		if (isBlankRow(rowCells)) continue;
		const line = rowIndex + 1;
		const errors: string[] = [];

		const roomName = toText(getCell('room'));
		const classroom = classroomByName.get(normalizeRoomName(roomName));
		if (!roomName) errors.push('ไม่มีห้อง');
		else if (!classroom) errors.push(`ไม่พบห้อง "${roomName}" ในระบบ`);

		const code = toCodeText(getCell('code'));
		if (!code) errors.push('ไม่มีรหัสนักเรียน');
		else if (firstLineByCode.has(code)) errors.push(`รหัสซ้ำกับแถว ${firstLineByCode.get(code)}`);
		else firstLineByCode.set(code, line);

		// Name: separate columns, or one "ชื่อ-สกุล" column (prefix detected when there's no prefix column).
		let prefix = toText(getCell('prefix'));
		let firstName = toText(getCell('firstName'));
		let lastName = toText(getCell('lastName'));
		if (columns.fullName !== undefined && (!firstName || columns.lastName === undefined)) {
			const splitName = splitThaiName(toText(getCell('fullName')));
			firstName = splitName.firstName;
			lastName = splitName.lastName;
			prefix ||= splitName.prefix;
		} else if (columns.prefix === undefined) {
			const splitName = splitThaiName(firstName);
			if (splitName.prefix) {
				prefix = splitName.prefix;
				firstName = splitName.firstName + (splitName.lastName ? ` ${splitName.lastName}` : '');
			}
		}
		if (!firstName) errors.push('ไม่มีชื่อ');
		if (!lastName) errors.push('ไม่มีนามสกุล');

		// เลขที่: from the sheet, or counted per room in file order when the column is missing/empty.
		const roomKey = classroom?.id ?? roomName;
		const nextNumber = (lastNumberByRoom.get(roomKey) ?? 0) + 1;
		lastNumberByRoom.set(roomKey, nextNumber);
		const numberText = toText(getCell('number'));
		const number = numberText ? Number.parseInt(numberText, 10) : nextNumber;
		if (!Number.isInteger(number) || number < 1) errors.push(`เลขที่ "${numberText}" ไม่ถูกต้อง`);

		const previousClassroomId = classroomIdByCode.get(code);
		rows.push({
			line,
			roomName,
			classroomId: classroom?.id,
			number,
			code,
			prefix,
			firstName,
			lastName,
			errors,
			status: errors.length ? 'error' : previousClassroomId === undefined ? 'new' : previousClassroomId === classroom?.id ? 'update' : 'move'
		});
	}
	return { rows, error: rows.length ? undefined : 'ไม่มีข้อมูลนักเรียนใต้หัวตาราง' };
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
	if (!header) return { rows: [], error: 'ไม่พบหัวตาราง — ต้องมีคอลัมน์ รหัสวิชา และ ชื่อวิชา (ดูไฟล์ตัวอย่าง)' };
	const columns = header.columnIndexes;
	if (columns.code === undefined || columns.name === undefined) return { rows: [], error: 'ต้องมีคอลัมน์ "รหัสวิชา" และ "ชื่อวิชา"' };

	const existingKeys = new Set(existingSubjects.map((subject) => `${subject.grade}|${subject.code}`));
	const firstLineByKey = new Map<string, number>();
	const rows: SubjectImportRow[] = [];
	for (let rowIndex = header.rowIndex + 1; rowIndex < sheet.length; rowIndex++) {
		const rowCells = sheet[rowIndex]!;
		if (isBlankRow(rowCells)) continue;
		const line = rowIndex + 1;
		const errors: string[] = [];
		const grade = columns.grade === undefined ? fallbackGrade : parseGrade(rowCells[columns.grade]);
		if (grade === null) errors.push(`ระดับชั้น "${toText(rowCells[columns.grade!])}" ไม่ถูกต้อง (ใช้ ม.1–ม.6)`);
		const code = normalizeSubjectCode(toCodeText(rowCells[columns.code]));
		const name = toText(rowCells[columns.name]);
		if (!code) errors.push('ไม่มีรหัสวิชา');
		if (!name) errors.push('ไม่มีชื่อวิชา');
		const gradeAndCode = `${grade}|${code}`;
		if (code && firstLineByKey.has(gradeAndCode)) errors.push(`รหัสวิชาซ้ำกับแถว ${firstLineByKey.get(gradeAndCode)}`);
		else firstLineByKey.set(gradeAndCode, line);
		rows.push({ line, grade, code, name, errors, status: errors.length ? 'error' : existingKeys.has(gradeAndCode) ? 'update' : 'new' });
	}
	return { rows, error: rows.length ? undefined : 'ไม่มีข้อมูลรายวิชาใต้หัวตาราง', usedFallbackGrade: columns.grade === undefined };
}
