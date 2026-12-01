// Turn spreadsheet rows (from read-excel-file) into student / subject rows for the import API.
// Pure functions: no app state, so they can be tested on their own.

export type Cell = string | number | boolean | Date | null;
export type Sheet = Cell[][];

// ---------- headers ----------

/** Header text compared without spaces, dashes, dots, underscores; lower-case. */
const normHeader = (v: Cell) =>
	String(v ?? '')
		.toLowerCase()
		.replace(/[\s\-._/()]+/g, '');

const STUDENT_COLUMNS = {
	room: ['ห้อง', 'ห้องเรียน', 'ชั้นห้อง', 'room', 'class', 'classroom'],
	number: ['เลขที่', 'ที่', 'ลำดับ', 'ลำดับที่', 'no', 'number'],
	code: ['รหัส', 'รหัสนักเรียน', 'เลขประจำตัว', 'เลขประจำตัวนักเรียน', 'code', 'studentid', 'studentcode', 'id'],
	prefix: ['คำนำหน้า', 'คำนำหน้าชื่อ', 'prefix', 'title'],
	firstName: ['ชื่อ', 'firstname', 'name'],
	lastName: ['นามสกุล', 'สกุล', 'lastname', 'surname'],
	fullName: ['ชื่อสกุล', 'ชื่อนามสกุล', 'fullname']
} as const;

const SUBJECT_COLUMNS = {
	grade: ['ระดับชั้น', 'ชั้น', 'ระดับ', 'grade', 'level'],
	code: ['รหัสวิชา', 'รหัส', 'code', 'subjectcode'],
	name: ['ชื่อวิชา', 'วิชา', 'รายวิชา', 'name', 'subject', 'subjectname']
} as const;

type ColumnMap<K extends string> = Partial<Record<K, number>>;

/** Find the header row in the first 15 rows: the row matching the most known column names (at least 2). */
function findHeader<K extends string>(sheet: Sheet, columns: Record<K, readonly string[]>) {
	let best: { row: number; map: ColumnMap<K>; hits: number } | null = null;
	for (let r = 0; r < Math.min(sheet.length, 15); r++) {
		const map: ColumnMap<K> = {};
		let hits = 0;
		sheet[r]!.forEach((cell, c) => {
			const h = normHeader(cell);
			if (!h) return;
			for (const key of Object.keys(columns) as K[])
				if (map[key] === undefined && columns[key].includes(h)) {
					map[key] = c;
					hits++;
					break;
				}
		});
		if (hits >= 2 && (!best || hits > best.hits)) best = { row: r, map, hits };
	}
	return best;
}

// ---------- values ----------

const text = (v: Cell | undefined) => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v)).trim();

/** Codes typed as numbers in Excel come back as numbers: 66001 -> "66001" (no ".0"). */
const codeText = (v: Cell | undefined) => (typeof v === 'number' ? String(Math.round(v)) : text(v));

/** "ม.4/1", "ม 4/1", "ม4/1", "4/1" -> "ม.4/1"; anything else just loses its spaces. */
export function normRoom(v: string) {
	const s = v.replace(/\s+/g, '');
	const m = s.match(/^(?:ม\.?)?(\d+)\/(\d+)$/);
	return m ? `ม.${m[1]}/${m[2]}` : s;
}

/** "ม.4", "4", "ม 4", "มัธยมศึกษาปีที่ 4", 4 -> 4 (1–6), otherwise null. */
export function parseGrade(v: Cell | undefined): number | null {
	const m = text(v).match(/[1-6]/);
	return m ? Number(m[0]) : null;
}

/** Longest first so "นางสาว" wins over "นาง". */
const PREFIXES = ['เด็กชาย', 'เด็กหญิง', 'นางสาว', 'ด.ช.', 'ด.ญ.', 'ดช.', 'ดญ.', 'นาย', 'นาง', 'Miss', 'Mrs.', 'Mr.', 'Ms.'];

/** "นางสาวพิมพ์ชนก ทองดี" -> { prefix: "นางสาว", first: "พิมพ์ชนก", last: "ทองดี" }. */
export function splitThaiName(full: string) {
	let rest = full.trim().replace(/\s+/g, ' ');
	let prefix = '';
	for (const p of PREFIXES)
		if (rest.startsWith(p)) {
			prefix = p;
			rest = rest.slice(p.length).trim();
			break;
		}
	const [first = '', ...last] = rest.split(' ');
	return { prefix, first, last: last.join(' ') };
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
	existing: { code: string; classroomId: string }[]
): { rows: StudentImportRow[]; error?: string } {
	const head = findHeader(sheet, STUDENT_COLUMNS);
	if (!head) return { rows: [], error: 'ไม่พบหัวตาราง — ต้องมีคอลัมน์อย่างน้อย ห้อง, รหัสนักเรียน, ชื่อ (ดูไฟล์ตัวอย่าง)' };
	const col = head.map;
	if (col.room === undefined) return { rows: [], error: 'ไม่พบคอลัมน์ "ห้อง"' };
	if (col.code === undefined) return { rows: [], error: 'ไม่พบคอลัมน์ "รหัสนักเรียน"' };
	if (col.firstName === undefined && col.fullName === undefined) return { rows: [], error: 'ไม่พบคอลัมน์ "ชื่อ" หรือ "ชื่อ-สกุล"' };

	const roomByName = new Map(classrooms.map((c) => [normRoom(c.name), c]));
	const roomOfCode = new Map(existing.map((s) => [s.code, s.classroomId]));
	const autoNumber = new Map<string, number>();
	const codeLine = new Map<string, number>();
	const rows: StudentImportRow[] = [];

	for (let r = head.row + 1; r < sheet.length; r++) {
		const cells = sheet[r]!;
		const get = (k: keyof typeof STUDENT_COLUMNS) => (col[k] === undefined ? undefined : cells[col[k]!]);
		if (cells.every((c) => text(c) === '')) continue; // blank line
		const line = r + 1;
		const errors: string[] = [];

		const roomName = text(get('room'));
		const room = roomByName.get(normRoom(roomName));
		if (!roomName) errors.push('ไม่มีห้อง');
		else if (!room) errors.push(`ไม่พบห้อง "${roomName}" ในระบบ`);

		const code = codeText(get('code'));
		if (!code) errors.push('ไม่มีรหัสนักเรียน');
		else if (codeLine.has(code)) errors.push(`รหัสซ้ำกับแถว ${codeLine.get(code)}`);
		else codeLine.set(code, line);

		// Name: separate columns, or one "ชื่อ-สกุล" column (prefix detected when there's no prefix column).
		let prefix = text(get('prefix'));
		let firstName = text(get('firstName'));
		let lastName = text(get('lastName'));
		if (col.fullName !== undefined && (!firstName || col.lastName === undefined)) {
			const n = splitThaiName(text(get('fullName')));
			firstName = n.first;
			lastName = n.last;
			prefix ||= n.prefix;
		} else if (col.prefix === undefined) {
			const n = splitThaiName(firstName);
			if (n.prefix) {
				prefix = n.prefix;
				firstName = n.first + (n.last ? ` ${n.last}` : '');
			}
		}
		if (!firstName) errors.push('ไม่มีชื่อ');
		if (!lastName) errors.push('ไม่มีนามสกุล');

		// เลขที่: from the sheet, or counted per room in file order when the column is missing/empty.
		const roomKey = room?.id ?? roomName;
		const counted = (autoNumber.get(roomKey) ?? 0) + 1;
		autoNumber.set(roomKey, counted);
		const raw = text(get('number'));
		const number = raw ? Number.parseInt(raw, 10) : counted;
		if (!Number.isInteger(number) || number < 1) errors.push(`เลขที่ "${raw}" ไม่ถูกต้อง`);

		const was = roomOfCode.get(code);
		rows.push({
			line,
			roomName,
			classroomId: room?.id,
			number,
			code,
			prefix,
			firstName,
			lastName,
			errors,
			status: errors.length ? 'error' : was === undefined ? 'new' : was === room?.id ? 'update' : 'move'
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

const normCode = (s: string) => s.replace(/\s+/g, '').toUpperCase();

/** `fallbackGrade` is used when the sheet has no grade column (one sheet per grade). */
export function parseSubjects(
	sheet: Sheet,
	existing: { grade: number; code: string }[],
	fallbackGrade: number
): { rows: SubjectImportRow[]; error?: string; usedFallbackGrade?: boolean } {
	const head = findHeader(sheet, SUBJECT_COLUMNS);
	if (!head) return { rows: [], error: 'ไม่พบหัวตาราง — ต้องมีคอลัมน์ รหัสวิชา และ ชื่อวิชา (ดูไฟล์ตัวอย่าง)' };
	const col = head.map;
	if (col.code === undefined || col.name === undefined) return { rows: [], error: 'ต้องมีคอลัมน์ "รหัสวิชา" และ "ชื่อวิชา"' };

	const have = new Set(existing.map((s) => `${s.grade}|${s.code}`));
	const keyLine = new Map<string, number>();
	const rows: SubjectImportRow[] = [];
	for (let r = head.row + 1; r < sheet.length; r++) {
		const cells = sheet[r]!;
		if (cells.every((c) => text(c) === '')) continue;
		const line = r + 1;
		const errors: string[] = [];
		const grade = col.grade === undefined ? fallbackGrade : parseGrade(cells[col.grade]);
		if (grade === null) errors.push(`ระดับชั้น "${text(cells[col.grade!])}" ไม่ถูกต้อง (ใช้ ม.1–ม.6)`);
		const code = normCode(codeText(cells[col.code]));
		const name = text(cells[col.name]);
		if (!code) errors.push('ไม่มีรหัสวิชา');
		if (!name) errors.push('ไม่มีชื่อวิชา');
		const key = `${grade}|${code}`;
		if (code && keyLine.has(key)) errors.push(`รหัสวิชาซ้ำกับแถว ${keyLine.get(key)}`);
		else keyLine.set(key, line);
		rows.push({ line, grade, code, name, errors, status: errors.length ? 'error' : have.has(key) ? 'update' : 'new' });
	}
	return { rows, error: rows.length ? undefined : 'ไม่มีข้อมูลรายวิชาใต้หัวตาราง', usedFallbackGrade: col.grade === undefined };
}
