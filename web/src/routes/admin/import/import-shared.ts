import type { Classroom, Student, Teacher } from '#lib/types.js';
import {
	normalizeRoomName,
	parseGrade,
	parseRoomAndTeacher,
	parseStudentData,
	type ExcelFile,
	type PeriodImportRow,
	type StudentImportRow,
	type SubjectImportRow,
	type TeacherImportRow
} from '#lib/utils/room-excel-import.js';
import { formatPeriodLabel } from '#lib/utils/attendance.js';
import { normalizeTeacherKey } from '#lib/utils/teacher-name.js';

export type ImportKind = 'classrooms' | 'teachers' | 'subjects' | 'periods';

export type PreviewRow = StudentImportRow | TeacherImportRow | SubjectImportRow | PeriodImportRow;

export interface ParsedHomeroomTeacher {
	name: string;
	isNew: boolean;
}

export interface ParsedClassroomSheet {
	sheetName: string;
	roomName: string;
	grade: number | null;
	classroomId?: string;
	teachers: ParsedHomeroomTeacher[];
	rows: StudentImportRow[];
	error?: string;
}

export interface SkippedImportItem {
	line: number;
	group: string;
	code: string;
	label: string;
	reasons: string[];
}

export interface ImportResultSummary {
	created: number;
	updated: number;
	skipped: number;
	classroomsCreated?: number;
	teachersCreated?: number;
	sourceFileName?: string;
	skippedItems: SkippedImportItem[];
}

export function buildSkippedItems(rows: PreviewRow[]): SkippedImportItem[] {
	return rows
		.filter((row) => row.status === 'error')
		.map((row) => {
			// before the student check: teacher rows have a firstName too
			if ('subjectCodes' in row) {
				return {
					line: row.line,
					group: 'ครู',
					code: row.subjectCodes.join(' ') || '—',
					label: row.name || '—',
					reasons: row.errors
				};
			}
			if ('firstName' in row) {
				const fullName = `${row.prefix}${row.firstName} ${row.lastName}`.trim();
				return {
					line: row.line,
					group: row.roomName || 'ไม่ระบุห้อง',
					code: row.code || '—',
					label: fullName || '—',
					reasons: row.errors
				};
			}
			if ('start' in row) {
				return {
					line: row.line,
					group: Number.isNaN(row.number) ? 'ไม่ระบุคาบ' : formatPeriodLabel(row.number),
					code: `${row.start || '—'}–${row.end || '—'}`,
					label: 'คาบเรียน',
					reasons: row.errors
				};
			}
			return {
				line: row.line,
				group: row.grade ? `ม.${row.grade}` : 'ไม่ระบุชั้น',
				code: row.code || '—',
				label: row.name || '—',
				reasons: row.errors
			};
		});
}

export function formatSkippedLogLine(item: SkippedImportItem) {
	const namePart = item.label && item.label !== '—' ? ` ${item.label}` : '';
	const codePart = item.code && item.code !== '—' ? ` (${item.code})` : '';
	return `ข้าม ${item.group} แถว ${item.line}:${namePart}${codePart} — ${item.reasons.join(' · ')}`;
}

export async function downloadSkippedReport(items: SkippedImportItem[], sourceFileName = '') {
	const { default: writeXlsxFile } = await import('write-excel-file/browser');
	const toHeaderCell = (title: string) => ({ value: title, fontWeight: 'bold' as const });
	const baseName = sourceFileName.replace(/\.xlsx$/i, '') || 'import';
	await writeXlsxFile(
		[
			['ห้อง / กลุ่ม', 'แถวในไฟล์', 'รหัส', 'รายการ / ชื่อ-สกุล', 'สาเหตุที่ยังไม่ได้นำเข้า'].map(toHeaderCell),
			...items.map((item) => [
				{ value: item.group },
				{ value: item.line },
				{ value: item.code },
				{ value: item.label },
				{ value: item.reasons.join(' · ') }
			])
		],
		{
			columns: [{ width: 14 }, { width: 12 }, { width: 16 }, { width: 28 }, { width: 42 }]
		}
	).toFile(`รายการที่ยังไม่ได้นำเข้า-${baseName}.xlsx`);
}

/** Parse every sheet of a multi-room Excel workbook and validate cross-sheet duplicates. */
export function parseClassroomWorkbook(
	sheets: ExcelFile,
	existingClassrooms: Classroom[],
	existingTeachers: Teacher[],
	existingStudents: Student[]
): ParsedClassroomSheet[] {
	const classroomByName = new Map(existingClassrooms.map((classroom) => [normalizeRoomName(classroom.name), classroom]));
	const seenStudentByCode = new Map<string, string>();
	const seenRoomNames = new Set<string>();
	const seenTeacherKeys = new Set(existingTeachers.map((teacher) => normalizeTeacherKey(teacher.name)));

	return sheets.map((item) => {
		const roomInfo = parseRoomAndTeacher(item.data);
		const normalizedName = roomInfo.roomName ? normalizeRoomName(roomInfo.roomName) : '';
		const grade = normalizedName ? parseGrade(normalizedName) : null;
		const classroom = normalizedName ? classroomByName.get(normalizedName) : undefined;
		const studentResult = parseStudentData(item.data, existingStudents, classroom?.id);

		const sheetErrors: string[] = [];
		if (roomInfo.error) {
			sheetErrors.push(roomInfo.error);
		}
		if (!normalizedName) {
			sheetErrors.push('ไม่พบชื่อห้องในหัวชีต');
		} else if (grade === null) {
			sheetErrors.push(`ระบุระดับชั้นจาก "${normalizedName}" ไม่ได้ (ต้องเป็น ม.1–ม.6)`);
		} else if (seenRoomNames.has(normalizedName)) {
			sheetErrors.push(`ห้อง "${normalizedName}" ซ้ำกับชีตก่อนหน้า`);
		} else {
			seenRoomNames.add(normalizedName);
		}

		const teachers = roomInfo.teachers.map((teacherName) => {
			const key = normalizeTeacherKey(teacherName);
			const isNew = Boolean(key) && !seenTeacherKeys.has(key);
			if (key) {
				seenTeacherKeys.add(key);
			}
			return { name: teacherName, isNew };
		});

		const rows: StudentImportRow[] = studentResult.rows.map((row) => {
			const errors = [...row.errors, ...sheetErrors];
			if (row.code) {
				const previousRoom = seenStudentByCode.get(row.code);
				if (previousRoom) {
					errors.push(`รหัสซ้ำกับห้อง ${previousRoom}`);
				} else {
					seenStudentByCode.set(row.code, normalizedName || item.sheet);
				}
			}
			const isMovingToNewRoom = !classroom && row.status === 'update';
			const status: StudentImportRow['status'] = errors.length ? 'error' : isMovingToNewRoom ? 'move' : row.status;
			return {
				...row,
				roomName: normalizedName || item.sheet,
				classroomId: classroom?.id,
				errors,
				status
			};
		});

		return {
			sheetName: item.sheet,
			roomName: normalizedName,
			grade,
			classroomId: classroom?.id,
			teachers,
			rows,
			error: sheetErrors[0] ?? studentResult.error
		};
	});
}

export const STATUS_LABEL = {
	new: 'ใหม่',
	update: 'อัปเดต',
	move: 'ย้ายห้อง',
	error: 'ผิดพลาด'
} as const;

export const STATUS_CHIP_CLASS = {
	new: '',
	update: 'text-ink-soft',
	move: '',
	error: 'border-absent-200 text-absent-ink'
} as const;

export async function downloadImportTemplate(
	importKind: ImportKind,
	periods: { number: number; start: string; end: string }[],
	schoolName = 'โรงเรียนตัวอย่างวิทยา'
) {
	const { default: writeXlsxFile } = await import('write-excel-file/browser');
	const toHeaderCell = (title: string) => ({ value: title, fontWeight: 'bold' as const, align: 'center' as const });
	const toCell = (value: string | number) => ({ value });

	if (importKind === 'classrooms') {
		const columns = [{ width: 8 }, { width: 14 }, { width: 12 }, { width: 16 }, { width: 18 }, { width: 16 }, { width: 22 }];
		const buildRoomSheet = (
			sheetName: string,
			roomNumber: string,
			teacherLine: string,
			students: [number, string, string, string, string, string?][]
		) => ({
			sheet: sheetName,
			columns,
			data: [
				[{ value: schoolName, fontWeight: 'bold' as const, align: 'center' as const, columnSpan: 7 }, null, null, null, null, null, null],
				[
					{
						value: `รายชื่อนักเรียนชั้นมัธยมศึกษาปีที่ ${roomNumber}  ภาคเรียนที่ 1  ปีการศึกษา 2569`,
						fontWeight: 'bold' as const,
						align: 'center' as const,
						columnSpan: 7
					},
					null,
					null,
					null,
					null,
					null,
					null
				],
				[{ value: teacherLine, align: 'center' as const, columnSpan: 7 }, null, null, null, null, null, null],
				[
					toHeaderCell('ลำดับ'),
					toHeaderCell('เลขประจำตัว'),
					toHeaderCell('คำนำหน้า'),
					{ value: 'ชื่อ-สกุล', fontWeight: 'bold' as const, align: 'center' as const, columnSpan: 2 },
					null,
					toHeaderCell('ลายมือชื่อ'),
					toHeaderCell('หมายเหตุ')
				],
				...students.map(([number, code, prefix, firstName, lastName, remark]) => [
					{ value: number, align: 'center' as const },
					{ value: code, align: 'center' as const },
					{ value: prefix },
					{ value: firstName },
					{ value: lastName },
					{ value: '' },
					{ value: remark ?? '' }
				])
			]
		});

		await writeXlsxFile([
			buildRoomSheet('1-1', '1/1', 'ครูที่ปรึกษา  1. นางสาวสมศรี ใจดี    2. นายประเสริฐ วงศ์ไทย', [
				[1, '04581', 'เด็กชาย', 'สมชาย', 'ใจดี'],
				[2, '04582', 'เด็กชาย', 'ธนกร', 'มีสุข'],
				[3, '04583', 'เด็กหญิง', 'พิมพ์ชนก', 'ทองดี', 'ย้ายเข้าใหม่']
			]),
			buildRoomSheet('1-2', '1/2', 'ครูที่ปรึกษา  1. นายวิชัย ศรีสุข    2.', [
				[1, '04601', 'เด็กชาย', 'ภูมิพัฒน์', 'สุขสวัสดิ์'],
				[2, '04602', 'เด็กหญิง', 'ณัฐธิดา', 'แสงทอง']
			])
		]).toFile('แม่แบบ-ห้องเรียนและนักเรียน.xlsx');
	} else if (importKind === 'teachers') {
		await writeXlsxFile(
			[
				['คำนำหน้า', 'ชื่อ', 'นามสกุล', 'วิชาที่สอน'].map(toHeaderCell),
				['นาย', 'สมชาย', 'ใจดี', 'ค21101 ค22101'].map(toCell),
				['นางสาว', 'สมศรี', 'รักเรียน', 'ท21101'].map(toCell),
				['นาง', 'วันดี', 'มีสุข', ''].map(toCell)
			],
			{ columns: [{ width: 12 }, { width: 18 }, { width: 18 }, { width: 28 }] }
		).toFile('แม่แบบ-ครู.xlsx');
	} else if (importKind === 'periods') {
		const examplePeriods = periods.length
			? periods
			: [
					{ number: 0, start: '08:00', end: '08:30' },
					{ number: 1, start: '08:30', end: '09:20' },
					{ number: 2, start: '09:20', end: '10:10' }
				];
		await writeXlsxFile([
			['คาบ', 'เวลาเริ่ม', 'เวลาสิ้นสุด'].map(toHeaderCell),
			...examplePeriods.map((period) => [period.number, period.start, period.end].map(toCell))
		]).toFile('แม่แบบ-คาบเรียน.xlsx');
	} else {
		await writeXlsxFile([
			['ระดับชั้น', 'รหัสวิชา', 'ชื่อวิชา'].map(toHeaderCell),
			['ม.1', 'ท21101', 'ภาษาไทย 1'].map(toCell),
			['ม.1', 'ค21101', 'คณิตศาสตร์ 1'].map(toCell),
			['ม.2', 'ท22101', 'ภาษาไทย 3'].map(toCell)
		]).toFile('แม่แบบ-รายวิชา.xlsx');
	}
}
