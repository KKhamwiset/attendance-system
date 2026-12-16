import type { ValidationError } from 'elysia';

/** Thai names for request fields, used to turn a schema failure into a sentence a teacher or admin can act on. */
const FIELD_LABELS: Record<string, string> = {
	date: 'วันที่',
	from: 'วันที่เริ่ม',
	to: 'วันที่สิ้นสุด',
	email: 'อีเมล',
	password: 'รหัสผ่าน',
	currentPassword: 'รหัสผ่านเดิม',
	newPassword: 'รหัสผ่านใหม่',
	pin: 'PIN',
	currentPin: 'PIN เดิม',
	newPin: 'PIN ใหม่',
	teacherId: 'ครู',
	classroomId: 'ห้อง',
	name: 'ชื่อ',
	code: 'รหัส',
	number: 'เลขที่/ลำดับ',
	prefix: 'คำนำหน้า',
	firstName: 'ชื่อ',
	lastName: 'นามสกุล',
	grade: 'ระดับชั้น',
	room: 'สถานที่',
	period: 'คาบ',
	subjectCode: 'รหัสวิชา',
	records: 'ผลการเช็คชื่อ',
	start: 'เวลาเริ่ม',
	end: 'เวลาสิ้นสุด',
	file: 'ไฟล์',
	rows: 'ข้อมูลในไฟล์',
	q: 'คำค้นหา',
	homeroomClassroomIds: 'ห้องที่เป็นที่ปรึกษา',
	homeroomTeacherIds: 'ครูที่ปรึกษา',
	category: 'ประเภท',
	before: 'ตำแหน่งหน้า',
	year: 'ปีการศึกษา',
	semester: 'ภาคเรียน',
	startDate: 'วันเปิดภาคเรียน',
	endDate: 'วันปิดภาคเรียน',
	academicYear: 'ปีการศึกษาที่จบ',
	warnThreshold: 'เกณฑ์เฝ้าระวัง',
	riskThreshold: 'เกณฑ์เสี่ยง มส.',
	minSessions: 'จำนวนคาบขั้นต่ำ',
	studentId: 'นักเรียน',
	type: 'ประเภทการลา',
	reason: 'เหตุผล',
	reviewNote: 'หมายเหตุการพิจารณา',
	points: 'คะแนน',
	departments: 'ฝ่าย',
	department: 'ฝ่าย',
	isHead: 'หัวหน้าฝ่าย'
};

type SchemaHints = { minLength?: number; maxLength?: number; minimum?: number; maximum?: number; minItems?: number; maxItems?: number; pattern?: string };

/** "/rows/3/code" -> "แถวที่ 4: รหัส"; "/email" -> "อีเมล". */
function describePath(path: string) {
	const parts = path.split('/').filter(Boolean);
	const field = [...parts].reverse().find((part) => !/^\d+$/.test(part));
	const label = (field && FIELD_LABELS[field]) ?? 'ข้อมูล';
	const rowIndex = parts[0] === 'rows' && /^\d+$/.test(parts[1] ?? '') ? Number(parts[1]) : null;
	return rowIndex !== null && field !== 'rows' ? `แถวที่ ${rowIndex + 1}: ${label}` : label;
}

/** A readable Thai message for a failed body/query/params check (the raw TypeBox message is English and technical). */
export function describeValidationError(error: ValidationError) {
	const failure = error.valueError;
	if (!failure) {
		return 'ข้อมูลที่ส่งมาไม่ถูกต้อง';
	}
	const label = describePath(failure.path);
	const schema = failure.schema as SchemaHints;
	if (label === 'ไฟล์') {
		// the same field takes images (2m) and the timetable PDF (20m): name the limit of this route's schema
		const maxSize = (failure.schema as { maxSize?: string }).maxSize?.replace(/m$/i, ' MB');
		return maxSize ? `กรุณาเลือกไฟล์ ขนาดไม่เกิน ${maxSize}` : 'กรุณาเลือกไฟล์';
	}
	const value = failure.value;
	if (value === undefined || value === null) {
		return `กรุณากรอก${label}`;
	}
	if (typeof value === 'string') {
		if (schema.minLength !== undefined && value.length < schema.minLength) {
			return schema.minLength <= 1 ? `กรุณากรอก${label}` : `${label}ต้องมีอย่างน้อย ${schema.minLength} ตัวอักษร`;
		}
		if (schema.maxLength !== undefined && value.length > schema.maxLength) {
			return `${label}ยาวเกิน ${schema.maxLength} ตัวอักษร`;
		}
		if (schema.pattern) {
			return `${label}รูปแบบไม่ถูกต้อง`;
		}
	}
	if (typeof value === 'number' && schema.minimum !== undefined && schema.maximum !== undefined && (value < schema.minimum || value > schema.maximum)) {
		return `${label}ต้องอยู่ระหว่าง ${schema.minimum}–${schema.maximum}`;
	}
	if (Array.isArray(value)) {
		if (schema.minItems !== undefined && value.length < schema.minItems) {
			return `${label}ว่างเปล่า`;
		}
		if (schema.maxItems !== undefined && value.length > schema.maxItems) {
			return `${label}มีมากเกินไป (ไม่เกิน ${schema.maxItems} รายการ)`;
		}
	}
	return `${label}ไม่ถูกต้อง`;
}
