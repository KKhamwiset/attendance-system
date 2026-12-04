// Run with `bun test` in web/. Kept outside src/ so svelte-check doesn't need bun's types.
import { describe, expect, test } from 'bun:test';
import {
	normalizeRoomName,
	parseGrade,
	parsePeriods,
	parseRoomAndTeacher,
	parseStudentData,
	parseSubjects,
	parseTeachers,
	parseTime,
	splitThaiName,
	type Sheet
} from '../src/lib/utils/room-excel-import';

describe('small helpers', () => {
	test('normalizeRoomName accepts the ways teachers type a room', () => {
		expect(['ม.4/1', 'ม 4/1', 'ม4/1', '4/1', ' 4 / 1 '].map(normalizeRoomName)).toEqual(['ม.4/1', 'ม.4/1', 'ม.4/1', 'ม.4/1', 'ม.4/1']);
		expect(normalizeRoomName('ห้อง สมุด')).toBe('ห้องสมุด');
	});

	test('splitThaiName takes the longest prefix', () => {
		expect(splitThaiName('นางสาวพิมพ์ชนก  ทองดี')).toEqual({ prefix: 'นางสาว', firstName: 'พิมพ์ชนก', lastName: 'ทองดี' });
		expect(splitThaiName('ด.ช.สมชาย ใจดี มาก')).toEqual({ prefix: 'ด.ช.', firstName: 'สมชาย', lastName: 'ใจดี มาก' });
		expect(splitThaiName('สมหญิง')).toEqual({ prefix: '', firstName: 'สมหญิง', lastName: '' });
	});

	test('parseGrade reads 1–6 out of any label', () => {
		expect([parseGrade('ม.4'), parseGrade('มัธยมศึกษาปีที่ 6'), parseGrade(2), parseGrade('ม.7'), parseGrade(null)]).toEqual([4, 6, 2, null, null]);
	});

	test('parseTime handles Excel fractions, Dates and Thai text', () => {
		expect(parseTime(8.5 / 24)).toBe('08:30');
		expect(parseTime(new Date(Date.UTC(1899, 11, 30, 13, 5)))).toBe('13:05');
		expect(parseTime('8.30 น.')).toBe('08:30');
		expect(parseTime('09:20:00')).toBe('09:20');
		expect(parseTime('25:00')).toBeNull();
		expect(parseTime('บ่าย')).toBeNull();
	});
});

describe('parseRoomAndTeacher', () => {
	test('finds the room and the numbered homeroom teachers above the table', () => {
		const sheet: Sheet = [
			['รายชื่อนักเรียน ชั้นมัธยมศึกษาปีที่ 4/2', null],
			['ครูที่ปรึกษา 1. นายสมศักดิ์ ใจดี 2. นางสมใจ รักเรียน', null],
			['เลขที่', 'ชื่อ']
		];
		expect(parseRoomAndTeacher(sheet)).toEqual({ roomName: 'ม.4/2', teachers: ['นายสมศักดิ์ ใจดี', 'นางสมใจ รักเรียน'] });
	});
});

describe('parseStudentData', () => {
	const title: Sheet[number] = ['รายชื่อนักเรียน ม.4/1', null, null, null];

	test('finds the header below a title row and reads separate columns', () => {
		const sheet: Sheet = [
			title,
			['เลขที่', 'เลขประจำตัว', 'ชื่อ', 'นามสกุล'],
			[1, 66001, 'ด.ช.สมชาย', 'ใจดี'],
			[null, null, null, null],
			[2, '66002', 'สมหญิง', 'รักเรียน'],
			['รวม 2 คน', null, null, null]
		];
		const result = parseStudentData(sheet, []);
		expect(result.error).toBeUndefined();
		expect(result.headerRowIndex).toBe(1);
		expect(result.rows.map(({ line, number, code, prefix, firstName, lastName, status }) => ({ line, number, code, prefix, firstName, lastName, status }))).toEqual([
			{ line: 3, number: 1, code: '66001', prefix: 'ด.ช.', firstName: 'สมชาย', lastName: 'ใจดี', status: 'new' },
			{ line: 5, number: 2, code: '66002', prefix: '', firstName: 'สมหญิง', lastName: 'รักเรียน', status: 'new' }
		]);
	});

	test('splits one combined name column, and reads a last name from the unlabeled column next to it', () => {
		const combined = parseStudentData([['รหัส', 'ชื่อ-สกุล'], ['1', 'นางสาวพิมพ์ชนก ทองดี']], []);
		expect(combined.rows[0]).toMatchObject({ prefix: 'นางสาว', firstName: 'พิมพ์ชนก', lastName: 'ทองดี', number: 1 });

		const adjacent = parseStudentData([['รหัส', 'ชื่อ-สกุล', null], ['1', 'นายก้อง', 'ฟ้าใส']], []);
		expect(adjacent.rows[0]).toMatchObject({ prefix: 'นาย', firstName: 'ก้อง', lastName: 'ฟ้าใส' });
	});

	test('flags duplicate codes, missing names and bad numbers as errors', () => {
		const sheet: Sheet = [
			['เลขที่', 'รหัส', 'ชื่อ', 'นามสกุล'],
			[1, 'A1', 'ก', 'ข'],
			[2, 'A1', 'ค', 'ง'],
			['x', 'A2', 'จ', null]
		];
		const [first, duplicate, broken] = parseStudentData(sheet, []).rows;
		expect(first!.status).toBe('new');
		expect(duplicate!.errors).toEqual(['รหัสซ้ำกับแถว 2']);
		expect(broken!.status).toBe('error');
		expect(broken!.errors).toEqual(['ไม่มีนามสกุล', 'เลขที่ "x" ไม่ถูกต้อง']);
	});

	test('marks students already in this room as update and students from another room as move', () => {
		const sheet: Sheet = [['รหัส', 'ชื่อ', 'นามสกุล'], ['S1', 'ก', 'ข'], ['S2', 'ค', 'ง']];
		const existing = [
			{ code: 'S1', classroomId: 'room-a' },
			{ code: 'S2', classroomId: 'room-b' }
		];
		expect(parseStudentData(sheet, existing, 'room-a').rows.map((row) => row.status)).toEqual(['update', 'move']);
	});

	test('explains what is missing when the header cannot be used', () => {
		expect(parseStudentData([['สวัสดี'], ['1']], []).error).toStartWith('ไม่พบหัวตาราง');
		expect(parseStudentData([['เลขที่', 'ชื่อ'], [1, 'ก']], []).error).toBe('ไม่พบคอลัมน์ "รหัสนักเรียน" หรือ "เลขประจำตัว"');
	});
});

describe('parseSubjects', () => {
	test('uses the fallback grade when the sheet has no grade column, and catches duplicates', () => {
		const sheet: Sheet = [['รหัสวิชา', 'ชื่อวิชา'], ['ท 31101', 'ภาษาไทย'], ['ท31101', 'ภาษาไทย ซ้ำ'], ['ค31101', 'คณิตศาสตร์']];
		const result = parseSubjects(sheet, [{ grade: 4, code: 'ค31101' }], 4);
		expect(result.usedFallbackGrade).toBe(true);
		expect(result.rows.map((row) => [row.code, row.status])).toEqual([
			['ท31101', 'new'],
			['ท31101', 'error'],
			['ค31101', 'update']
		]);
	});
});

describe('parseTeachers', () => {
	test('joins prefix and name, matches existing teachers without their prefix, checks subject codes', () => {
		const sheet: Sheet = [
			['รายชื่อครู'],
			['คำนำหน้า', 'ชื่อ', 'นามสกุล', 'วิชาที่สอน'],
			['นาย', 'สมชาย', 'ใจดี', 'ค21101, ค 22101'],
			['นางสาว', 'สมศรี', 'รักเรียน', null],
			['', 'ไม่มี', 'คำนำหน้า', 'X1'],
			['นาย', 'สมชาย', 'ใจดี', '']
		];
		const result = parseTeachers(sheet, ['สมศรี รักเรียน'], ['ค21101', 'ค22101']);
		expect(result.rows.map((row) => [row.line, row.name, row.subjectCodes, row.status])).toEqual([
			[3, 'นายสมชาย ใจดี', ['ค21101', 'ค22101'], 'new'],
			[4, 'นางสาวสมศรี รักเรียน', [], 'update'],
			[5, 'ไม่มี คำนำหน้า', ['X1'], 'error'],
			[6, 'นายสมชาย ใจดี', [], 'error']
		]);
		expect(result.rows[2]!.errors).toEqual(['ไม่มีคำนำหน้า', 'ไม่พบรหัสวิชา X1 — นำเข้ารายวิชาก่อน']);
		expect(result.rows[3]!.errors).toEqual(['ชื่อซ้ำกับแถว 3']);
	});

	test('needs prefix, first and last name as separate columns', () => {
		expect(parseTeachers([['ชื่อ-สกุล', 'วิชาที่สอน'], ['นายสมชาย ใจดี', '']], [], []).error).toBeDefined();
		expect(parseTeachers([['คำนำหน้า', 'ชื่อ', 'วิชาที่สอน'], ['นาย', 'สมชาย', '']], [], []).error).toContain('นามสกุล');
	});
});

describe('parsePeriods', () => {
	test('reads homeroom as period 0 and flags overlapping times', () => {
		const sheet: Sheet = [
			['คาบ', 'เวลาเริ่ม', 'เวลาสิ้นสุด'],
			['โฮมรูม', '08:00', '08:20'],
			[1, '08:30', '09:20'],
			[2, '09:10', '10:00'],
			[3, '11:00', '10:00']
		];
		const rows = parsePeriods(sheet, [{ number: 1 }]).rows;
		expect(rows.map((row) => [row.number, row.status])).toEqual([
			[0, 'new'],
			[1, 'update'],
			[2, 'error'],
			[3, 'error']
		]);
		expect(rows[2]!.errors).toEqual(['เวลาทับกับคาบ 1']);
		expect(rows[3]!.errors).toEqual(['เวลาเริ่มต้องก่อนเวลาสิ้นสุด']);
	});
});
