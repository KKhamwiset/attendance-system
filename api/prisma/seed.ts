// Seeds demo data (development only). DELETES existing data first, so it refuses to run in production.
// Demo logins (development only):
//   admin: admin@school.ac.th / admin1234
//   teachers: pick a name on the login page, PIN 1234
// Production's first admin comes from seed-if-empty.ts (ADMIN_EMAIL / ADMIN_PASSWORD) instead.
import type { AttendanceStatus } from '../src/generated/prisma/client';
import { prisma, toDbDate } from '../src/shared/db';
import { formatPeriodLabel, formatThaiDate, HOMEROOM_PERIOD, HOMEROOM_SUBJECT_CODE, studentFullName } from '../src/shared/format';

if (process.env.NODE_ENV === 'production') {
	console.error('seed.ts wipes the database and loads demo data with known passwords — it does not run with NODE_ENV=production.');
	process.exit(1);
}

const ADMIN_PASSWORD = 'admin1234';
const TEACHER_PIN = '1234';
const SEED_SCHOOL_DAYS = 15;
const ATTENDANCE_BATCH_SIZE = 5000;

// Deterministic pseudo-random numbers in [0, 1) so every seed run produces the same data.
let randomState = 42;
const random = () => ((randomState = (randomState * 16807) % 2147483647) - 1) / 2147483646;

const DEFAULT_PERIODS = [
	{ number: 0, start: '08:00', end: '08:30' },
	{ number: 1, start: '08:30', end: '09:20' },
	{ number: 2, start: '09:20', end: '10:10' },
	{ number: 3, start: '10:20', end: '11:10' },
	{ number: 4, start: '11:10', end: '12:00' },
	{ number: 5, start: '13:00', end: '13:50' },
	{ number: 6, start: '13:50', end: '14:40' },
	{ number: 7, start: '14:40', end: '15:30' }
];
const REGULAR_PERIODS = DEFAULT_PERIODS.filter((period) => period.number > HOMEROOM_PERIOD);

const TEACHERS = [
	{ key: 't1', name: 'สมศรี ใจดี', subject: 'คณิตศาสตร์', codePrefix: 'ค' },
	{ key: 't2', name: 'ประเสริฐ วงศ์ไทย', subject: 'ภาษาไทย', codePrefix: 'ท' },
	{ key: 't3', name: 'Jennifer Moore', subject: 'ภาษาอังกฤษ', codePrefix: 'อ' },
	{ key: 't4', name: 'วิชัย ศรีสุข', subject: 'ฟิสิกส์', codePrefix: 'ว' },
	{ key: 't5', name: 'มาลี พรหมมา', subject: 'เคมี', codePrefix: 'ว' },
	{ key: 't6', name: 'ธนพล แก้วมณี', subject: 'ชีววิทยา', codePrefix: 'ว' },
	{ key: 't7', name: 'อรุณี ทองคำ', subject: 'สังคมศึกษา', codePrefix: 'ส' },
	{ key: 't8', name: 'กิตติ บุญมา', subject: 'วิทยาการคำนวณ', codePrefix: 'ว' },
	{ key: 't9', name: 'สุภาวดี รัตนชัย', subject: 'คณิตศาสตร์', codePrefix: 'ค' },
	{ key: 't10', name: 'ชานนท์ ปัญญาดี', subject: 'พลศึกษา', codePrefix: 'พ' },
	{ key: 't11', name: 'นภาพร ชัยเจริญ', subject: 'ศิลปะ', codePrefix: 'ศ' },
	{ key: 't12', name: 'เกรียงไกร มั่นคง', subject: 'การงานอาชีพ', codePrefix: 'ง' },
	{ key: 't13', name: 'วรรณิภา แสงสุวรรณ', subject: 'ภาษาไทย', codePrefix: 'ท' },
	{ key: 't14', name: 'ปิยะวัฒน์ อินทรีย์', subject: 'ภาษาอังกฤษ', codePrefix: 'อ' },
	{ key: 't15', name: 'รัตนาภรณ์ สุขใจ', subject: 'สังคมศึกษา', codePrefix: 'ส' },
	{ key: 't16', name: 'อดิศร ภูมิพัฒน์', subject: 'วิทยาศาสตร์', codePrefix: 'ว' }
] as const;

const CLASSES = [
	{ name: 'ม.1/1', grade: 1, room: 'อาคาร 1 ห้อง 101', homeroom: ['t9', 't13'], absentBias: 0.02, todayPeriods: 7 },
	{ name: 'ม.1/2', grade: 1, room: 'อาคาร 1 ห้อง 102', homeroom: ['t10'], absentBias: 0.04, todayPeriods: 5 },
	{ name: 'ม.2/1', grade: 2, room: 'อาคาร 1 ห้อง 201', homeroom: ['t11', 't14'], absentBias: 0.03, todayPeriods: 7 },
	{ name: 'ม.2/2', grade: 2, room: 'อาคาร 1 ห้อง 202', homeroom: ['t12'], absentBias: 0.05, todayPeriods: 4 },
	{ name: 'ม.3/1', grade: 3, room: 'อาคาร 2 ห้อง 101', homeroom: ['t15', 't16'], absentBias: 0.03, todayPeriods: 6 },
	{ name: 'ม.3/2', grade: 3, room: 'อาคาร 2 ห้อง 102', homeroom: ['t13'], absentBias: 0.06, todayPeriods: 3 },
	{ name: 'ม.4/1', grade: 4, room: 'อาคาร 2 ห้อง 201', homeroom: ['t1', 't3'], absentBias: 0.02, todayPeriods: 7 },
	{ name: 'ม.4/2', grade: 4, room: 'อาคาร 2 ห้อง 202', homeroom: ['t2'], absentBias: 0.05, todayPeriods: 5 },
	{ name: 'ม.5/1', grade: 5, room: 'อาคาร 3 ห้อง 301', homeroom: ['t1'], absentBias: 0.04, todayPeriods: 6 },
	{ name: 'ม.5/2', grade: 5, room: 'อาคาร 3 ห้อง 302', homeroom: ['t4', 't5'], absentBias: 0.07, todayPeriods: 2 },
	{ name: 'ม.6/1', grade: 6, room: 'อาคาร 4 ห้อง 401', homeroom: ['t6'], absentBias: 0.05, todayPeriods: 4 },
	{ name: 'ม.6/2', grade: 6, room: 'อาคาร 4 ห้อง 402', homeroom: ['t7', 't8'], absentBias: 0.1, todayPeriods: 0 }
] as const;

const MALE_FIRST_NAMES = [
	'ณัฐวุฒิ',
	'ภูมิพัฒน์',
	'ธนกร',
	'กิตติพัศ',
	'ปกรณ์',
	'ศุภกร',
	'วรเมธ',
	'ชยพล',
	'พีรพัฒน์',
	'อชิระ',
	'ธีรภัทร',
	'ปวริศ',
	'คณิน',
	'รัชชานนท์',
	'พชรพล',
	'สิรวิชญ์',
	'นภัทร',
	'จิรายุ',
	'ภานุพงศ์',
	'อัครวินท์'
];

const FEMALE_FIRST_NAMES = [
	'ณัฐธิดา',
	'พิมพ์ชนก',
	'ชนิดา',
	'กัญญาณัฐ',
	'ปุณยวีร์',
	'ศิริกาญจน์',
	'อริสา',
	'ธัญชนก',
	'มนัสนันท์',
	'วรินทร',
	'ภัทรภร',
	'ชลธิชา',
	'ปภาวรินท์',
	'นันทิกานต์',
	'สุพิชญา',
	'พิชญ์สินี',
	'กันต์กนิษฐ์',
	'ณิชาภัทร',
	'แพรวา',
	'อภิชญา'
];

const LAST_NAMES = [
	'สุขสวัสดิ์',
	'ทองดี',
	'มีสุข',
	'แสงทอง',
	'วงศ์สวัสดิ์',
	'ศรีวงศ์',
	'จันทร์เพ็ญ',
	'พรหมสุวรรณ',
	'บุญเรือง',
	'รัตนพันธ์',
	'อินทร์แก้ว',
	'เพชรรัตน์',
	'เจริญสุข',
	'พิทักษ์กุล',
	'ตั้งใจจริง',
	'วิริยะพงศ์',
	'ชัยวัฒน์',
	'สุวรรณโชติ',
	'ลิ้มสกุล',
	'ประเสริฐศรี',
	'ศิริวัฒนา',
	'กิตติคุณ',
	'อมรรัตน์',
	'นพคุณ'
];

const SUBJECT_GROUPS = [
	['ท', 'ภาษาไทย'],
	['ค', 'คณิตศาสตร์'],
	['ว', 'วิทยาศาสตร์'],
	['ส', 'สังคมศึกษา'],
	['พ', 'สุขศึกษาและพลศึกษา'],
	['ศ', 'ศิลปะ'],
	['ง', 'การงานอาชีพ'],
	['อ', 'ภาษาอังกฤษ']
] as const;

const STATUS_WORDS: Record<AttendanceStatus, string> = {
	PRESENT: 'มา',
	LATE: 'สาย',
	ABSENT: 'ขาด',
	LEAVE: 'ลา'
};

function subjectCodeFor(grade: number, codePrefix: string) {
	if (grade <= 3) {
		return `${codePrefix}2${grade}101`;
	}
	return `${codePrefix}3${grade - 3}101`;
}

function composeDemoSubjects(grades: number[]) {
	return grades.flatMap((grade) =>
		SUBJECT_GROUPS.map(([codePrefix, name]) => ({
			grade,
			code: subjectCodeFor(grade, codePrefix),
			name: `${name} ${grade <= 3 ? grade : grade - 3}`
		}))
	);
}

function formatLocalDateKey(date: Date) {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Recent weekdays ending on today (or next Monday on weekends, matching web TODAY_KEY). */
function getRecentSchoolDayKeys(count: number) {
	const cursor = new Date();
	const weekday = cursor.getDay();
	if (weekday === 6) {
		cursor.setDate(cursor.getDate() + 2);
	} else if (weekday === 0) {
		cursor.setDate(cursor.getDate() + 1);
	}

	const keys: string[] = [];
	while (keys.length < count) {
		const day = cursor.getDay();
		if (day !== 0 && day !== 6) {
			keys.push(formatLocalDateKey(cursor));
		}
		cursor.setDate(cursor.getDate() - 1);
	}
	return keys.reverse();
}

function pickAttendanceStatus(absentBias: number, isPeriodOne: boolean, isHighRiskStudent: boolean): AttendanceStatus {
	const roll = random();
	const extra = isHighRiskStudent ? 0.14 : 0;
	const absentThreshold = absentBias + extra * 0.55;
	const leaveThreshold = absentThreshold + 0.03 + extra * 0.15;
	const lateThreshold = leaveThreshold + (isPeriodOne ? 0.08 : 0.035) + extra * 0.3;

	if (roll < absentThreshold) {
		return 'ABSENT';
	}
	if (roll < leaveThreshold) {
		return 'LEAVE';
	}
	if (roll < lateThreshold) {
		return 'LATE';
	}
	return 'PRESENT';
}

async function main() {
	await prisma.auditLog.deleteMany();
	await prisma.subject.deleteMany();
	await prisma.attendanceSession.deleteMany();
	await prisma.scheduleSlot.deleteMany();
	await prisma.student.deleteMany();
	await prisma.classroom.deleteMany();
	await prisma.teacher.deleteMany();
	await prisma.user.deleteMany();

	for (const period of DEFAULT_PERIODS) {
		await prisma.period.upsert({
			where: { number: period.number },
			create: period,
			update: { start: period.start, end: period.end }
		});
	}

	const admin = await prisma.user.create({
		data: {
			name: 'ผู้ดูแลระบบ',
			email: 'admin@school.ac.th',
			passwordHash: await Bun.password.hash(ADMIN_PASSWORD),
			role: 'ADMIN'
		}
	});

	const pinHash = await Bun.password.hash(TEACHER_PIN);
	const teacherIdByKey: Record<string, string> = {};
	const teachers: ((typeof TEACHERS)[number] & { id: string })[] = [];
	for (const teacherSeed of TEACHERS) {
		const createdTeacher = await prisma.teacher.create({ data: { name: teacherSeed.name, pinHash } });
		teacherIdByKey[teacherSeed.key] = createdTeacher.id;
		teachers.push({ ...teacherSeed, id: createdTeacher.id });
	}

	const codeSequenceByGrade = new Map<number, number>([
		[1, 69001],
		[2, 68001],
		[3, 67001],
		[4, 66001],
		[5, 65001],
		[6, 64001]
	]);

	const seededClassrooms: {
		id: string;
		name: string;
		grade: number;
		room: string;
		absentBias: number;
		todayPeriods: number;
		homeroomTeacherId: string;
		homeroomTeacherName: string;
		students: { id: string; number: number; prefix: string; firstName: string; lastName: string }[];
		slotByDayPeriod: Map<string, { teacherId: string; teacherName: string; subjectCode: string }>;
	}[] = [];

	for (const [classIndex, classSeed] of CLASSES.entries()) {
		const classroom = await prisma.classroom.create({
			data: {
				name: classSeed.name,
				grade: classSeed.grade,
				room: classSeed.room,
				homeroomTeachers: { connect: classSeed.homeroom.map((teacherKey) => ({ id: teacherIdByKey[teacherKey]! })) }
			}
		});

		const studentCount = 18 + Math.floor(random() * 5);
		const studentRows = [];
		let nextCode = codeSequenceByGrade.get(classSeed.grade)!;
		for (let number = 1; number <= studentCount; number++) {
			const isMale = number <= studentCount / 2;
			const firstNames = isMale ? MALE_FIRST_NAMES : FEMALE_FIRST_NAMES;
			const prefix = classSeed.grade <= 3 ? (isMale ? 'เด็กชาย' : 'เด็กหญิง') : isMale ? 'นาย' : 'นางสาว';
			studentRows.push({
				code: String(nextCode++),
				number,
				prefix,
				firstName: firstNames[Math.floor(random() * firstNames.length)]!,
				lastName: LAST_NAMES[Math.floor(random() * LAST_NAMES.length)]!,
				classroomId: classroom.id
			});
		}
		codeSequenceByGrade.set(classSeed.grade, nextCode);

		const createdStudents = await prisma.student.createManyAndReturn({
			data: studentRows,
			select: { id: true, number: true, prefix: true, firstName: true, lastName: true }
		});
		createdStudents.sort((first, second) => first.number - second.number);

		const slots = [];
		const slotByDayPeriod = new Map<string, { teacherId: string; teacherName: string; subjectCode: string }>();
		for (let day = 1; day <= 5; day++) {
			for (const period of REGULAR_PERIODS) {
				if ((period.number + day + classIndex) % 7 === 0) {
					continue;
				}
				const teacher = teachers[(period.number * 3 + day * 5 + classIndex) % teachers.length]!;
				const subjectCode = subjectCodeFor(classSeed.grade, teacher.codePrefix);
				slotByDayPeriod.set(`${day}:${period.number}`, {
					teacherId: teacher.id,
					teacherName: teacher.name,
					subjectCode
				});
				slots.push({
					classroomId: classroom.id,
					teacherId: teacher.id,
					subject: teacher.subject,
					day,
					period: period.number,
					room:
						teacher.subject === 'วิทยาการคำนวณ'
							? 'ห้องคอมพิวเตอร์ 1'
							: teacher.subject === 'เคมี'
								? 'ห้องปฏิบัติการเคมี'
								: teacher.subject === 'พลศึกษา'
									? 'สนามกีฬา'
									: classSeed.room
				});
			}
		}
		await prisma.scheduleSlot.createMany({ data: slots });

		const primaryHomeroomKey = classSeed.homeroom[0];
		const primaryHomeroomTeacher = teachers.find((teacher) => teacher.key === primaryHomeroomKey) ?? teachers[0]!;
		seededClassrooms.push({
			id: classroom.id,
			name: classSeed.name,
			grade: classSeed.grade,
			room: classSeed.room,
			absentBias: classSeed.absentBias,
			todayPeriods: classSeed.todayPeriods,
			homeroomTeacherId: primaryHomeroomTeacher.id,
			homeroomTeacherName: primaryHomeroomTeacher.name,
			students: createdStudents,
			slotByDayPeriod
		});
	}

	const grades = [...new Set(CLASSES.map((classSeed) => classSeed.grade))];
	const { count: subjectCount } = await prisma.subject.createMany({ data: composeDemoSubjects(grades) });

	// Seed attendance across the last 15 weekdays so reports, charts, and room tables have rich data.
	const schoolDayKeys = getRecentSchoolDayKeys(SEED_SCHOOL_DAYS);
	const latestDayKey = schoolDayKeys[schoolDayKeys.length - 1]!;

	const sessionPlans: {
		classroom: (typeof seededClassrooms)[number];
		dateKey: string;
		date: Date;
		period: number;
		subjectCode: string;
		teacherId: string;
		teacherName: string;
	}[] = [];

	for (const dateKey of schoolDayKeys) {
		const date = toDbDate(dateKey);
		const weekday = date.getUTCDay();
		const isToday = dateKey === latestDayKey;

		for (const [classIndex, classroom] of seededClassrooms.entries()) {
			const maxPeriods = isToday ? classroom.todayPeriods : REGULAR_PERIODS.length;
			// Morning Homeroom check-in (period 0) recorded by the homeroom teacher.
			if (!isToday || classroom.todayPeriods > 0) {
				sessionPlans.push({
					classroom,
					dateKey,
					date,
					period: HOMEROOM_PERIOD,
					subjectCode: HOMEROOM_SUBJECT_CODE,
					teacherId: classroom.homeroomTeacherId,
					teacherName: classroom.homeroomTeacherName
				});
			}

			let previousPlan: (typeof sessionPlans)[number] | null = null;
			for (let period = 1; period <= maxPeriods; period++) {
				// Leave an occasional unchecked period on past days for realism.
				if (!isToday && (classIndex + period + weekday) % 11 === 0) {
					previousPlan = null;
					continue;
				}

				// Make realistic double-period classes (same subject + same teacher across 2 consecutive periods).
				const isConsecutiveDouble =
					previousPlan !== null &&
					previousPlan.period === period - 1 &&
					((classIndex % 2 === 0 && (period === 2 || period === 6)) || (classIndex % 3 === 1 && period === 4));

				if (isConsecutiveDouble && previousPlan) {
					const plan = {
						classroom,
						dateKey,
						date,
						period,
						subjectCode: previousPlan.subjectCode,
						teacherId: previousPlan.teacherId,
						teacherName: previousPlan.teacherName
					};
					sessionPlans.push(plan);
					previousPlan = null;
					continue;
				}

				const slot = classroom.slotByDayPeriod.get(`${weekday}:${period}`);
				const fallbackTeacher = teachers[(classIndex + period) % teachers.length]!;
				const teacherId = slot?.teacherId ?? fallbackTeacher.id;
				const teacherName = slot?.teacherName ?? fallbackTeacher.name;
				const subjectCode = slot?.subjectCode ?? subjectCodeFor(classroom.grade, fallbackTeacher.codePrefix);

				const plan = { classroom, dateKey, date, period, subjectCode, teacherId, teacherName };
				sessionPlans.push(plan);
				previousPlan = plan;
			}
		}
	}

	const createdSessions = await prisma.attendanceSession.createManyAndReturn({
		data: sessionPlans.map((plan) => ({
			classroomId: plan.classroom.id,
			date: plan.date,
			period: plan.period,
			subjectCode: plan.subjectCode,
			recordedById: plan.teacherId
		})),
		select: { id: true }
	});

	const attendanceRows: { sessionId: string; studentId: string; status: AttendanceStatus }[] = [];
	const auditLogRows: {
		createdAt: Date;
		actorRole: 'ADMIN' | 'TEACHER';
		actorId: string;
		actorName: string;
		action: string;
		summary: string;
		classroomId: string | null;
		details?: object;
	}[] = [];

	const baseTimestamp = Date.now();

	for (let index = 0; index < sessionPlans.length; index++) {
		const plan = sessionPlans[index]!;
		const session = createdSessions[index]!;
		const counts: Record<AttendanceStatus, number> = { PRESENT: 0, LATE: 0, ABSENT: 0, LEAVE: 0 };
		const notPresent: { studentId: string; name: string; status: string }[] = [];

		for (const student of plan.classroom.students) {
			const isHighRiskStudent = student.number === 3 || student.number === 11;
			const status = pickAttendanceStatus(plan.classroom.absentBias, plan.period <= 1, isHighRiskStudent);
			counts[status]++;
			attendanceRows.push({ sessionId: session.id, studentId: student.id, status });
			if (status !== 'PRESENT') {
				notPresent.push({
					studentId: student.id,
					name: studentFullName(student),
					status: status.toLowerCase()
				});
			}
		}

		// Record audit logs for today's sessions so /admin/logs shows realistic recent activity.
		if (plan.dateKey === latestDayKey && plan.period <= 2) {
			const countText = (Object.keys(counts) as AttendanceStatus[])
				.map((status) => `${STATUS_WORDS[status]} ${counts[status]}`)
				.join(' · ');
			const where = `${plan.classroom.name} ${formatPeriodLabel(plan.period)} วันที่ ${formatThaiDate(plan.date)}`;
			const subjectSummary = plan.period === HOMEROOM_PERIOD ? '' : ` วิชา ${plan.subjectCode}`;
			auditLogRows.push({
				createdAt: new Date(baseTimestamp - (sessionPlans.length - index) * 60_000),
				actorRole: 'TEACHER',
				actorId: plan.teacherId,
				actorName: plan.teacherName,
				action: 'attendance.create',
				summary: `เช็คชื่อ ${where}${subjectSummary} — ${countText}`,
				classroomId: plan.classroom.id,
				details: {
					date: plan.dateKey,
					period: plan.period,
					subjectCode: plan.subjectCode,
					counts: {
						present: counts.PRESENT,
						late: counts.LATE,
						absent: counts.ABSENT,
						leave: counts.LEAVE
					},
					notPresent
				}
			});
		}
	}

	for (let offset = 0; offset < attendanceRows.length; offset += ATTENDANCE_BATCH_SIZE) {
		await prisma.attendance.createMany({ data: attendanceRows.slice(offset, offset + ATTENDANCE_BATCH_SIZE) });
	}

	// Add sample admin & attendance-update audit entries across categories.
	const sampleRoom = seededClassrooms[6]!; // ม.4/1
	const sampleStudent = sampleRoom.students[2]!;
	const sampleTeacher = teachers[0]!;
	auditLogRows.push(
		{
			createdAt: new Date(baseTimestamp - 15 * 60_000),
			actorRole: 'TEACHER',
			actorId: sampleTeacher.id,
			actorName: sampleTeacher.name,
			action: 'attendance.update',
			summary: `แก้การเช็คชื่อ ${sampleRoom.name} คาบ 1 วันที่ ${formatThaiDate(toDbDate(latestDayKey))} — เปลี่ยนสถานะ 1 คน`,
			classroomId: sampleRoom.id,
			details: {
				date: latestDayKey,
				period: 1,
				subjectCode: subjectCodeFor(sampleRoom.grade, sampleTeacher.codePrefix),
				previousSubjectCode: subjectCodeFor(sampleRoom.grade, sampleTeacher.codePrefix),
				changes: [
					{
						studentId: sampleStudent.id,
						name: studentFullName(sampleStudent),
						from: 'absent',
						to: 'late'
					}
				]
			}
		},
		{
			createdAt: new Date(baseTimestamp - 2 * 3600_000),
			actorRole: 'ADMIN',
			actorId: admin.id,
			actorName: admin.name,
			action: 'import.students',
			summary: `นำเข้านักเรียนจาก Excel: เพิ่ม ${seededClassrooms.reduce((sum, room) => sum + room.students.length, 0)} · อัปเดต 0`,
			classroomId: null
		},
		{
			createdAt: new Date(baseTimestamp - 4 * 3600_000),
			actorRole: 'ADMIN',
			actorId: admin.id,
			actorName: admin.name,
			action: 'teacher.pin_reset',
			summary: `ตั้ง PIN ใหม่ให้ครู ${teachers[2]!.name}`,
			classroomId: null
		},
		{
			createdAt: new Date(baseTimestamp - 24 * 3600_000),
			actorRole: 'ADMIN',
			actorId: admin.id,
			actorName: admin.name,
			action: 'classroom.update',
			summary: `แก้ไขห้อง ${sampleRoom.name} (${sampleRoom.room})`,
			classroomId: sampleRoom.id
		}
	);

	await prisma.auditLog.createMany({ data: auditLogRows });

	const [studentCount, slotCount, sessionCount, recordCount, logCount] = await Promise.all([
		prisma.student.count(),
		prisma.scheduleSlot.count(),
		prisma.attendanceSession.count(),
		prisma.attendance.count(),
		prisma.auditLog.count()
	]);
	console.log(
		`Seeded: ${TEACHERS.length} teachers, ${CLASSES.length} classrooms (ม.1–ม.6), ${studentCount} students, ${DEFAULT_PERIODS.length} periods, ${subjectCount} subjects, ${slotCount} slots, ${sessionCount} attendance sessions (${recordCount} records across ${schoolDayKeys.length} school days), ${logCount} audit logs`
	);
}

main()
	.catch((error) => {
		console.error(error);
		process.exit(1);
	})
	.finally(() => prisma.$disconnect());
