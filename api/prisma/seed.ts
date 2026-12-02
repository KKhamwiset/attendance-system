// Seeds demo data (same data set as the UI prototype). DELETES everything first, so it refuses to run in production.
// Demo logins (development only):
//   admin: admin@school.ac.th / admin1234
//   teachers: pick a name on the login page, PIN 1234
// Production's first admin comes from seed-if-empty.ts (ADMIN_EMAIL / ADMIN_PASSWORD) instead.
import { prisma } from '../src/shared/db';

if (process.env.NODE_ENV === 'production') {
	console.error('seed.ts wipes the database and loads demo data with known passwords — it does not run with NODE_ENV=production.');
	process.exit(1);
}

const ADMIN_PASSWORD = 'admin1234';
const TEACHER_PIN = '1234';

// Deterministic pseudo-random numbers in [0, 1) so every seed run produces the same data.
let randomState = 42;
const random = () => ((randomState = (randomState * 16807) % 2147483647) - 1) / 2147483646;

const TEACHERS = [
	{ key: 't1', name: 'สมศรี ใจดี', subject: 'คณิตศาสตร์' },
	{ key: 't2', name: 'ประเสริฐ วงศ์ไทย', subject: 'ภาษาไทย' },
	{ key: 't3', name: 'Jennifer Moore', subject: 'ภาษาอังกฤษ' },
	{ key: 't4', name: 'วิชัย ศรีสุข', subject: 'ฟิสิกส์' },
	{ key: 't5', name: 'มาลี พรหมมา', subject: 'เคมี' },
	{ key: 't6', name: 'ธนพล แก้วมณี', subject: 'ชีววิทยา' },
	{ key: 't7', name: 'อรุณี ทองคำ', subject: 'สังคมศึกษา' },
	{ key: 't8', name: 'กิตติ บุญมา', subject: 'วิทยาการคำนวณ' }
];
const CLASSES = [
	{ name: 'ม.4/1', grade: 4, room: 'อาคาร 2 ห้อง 201', homeroom: ['t1', 't3'] },
	{ name: 'ม.4/2', grade: 4, room: 'อาคาร 2 ห้อง 202', homeroom: ['t2'] },
	{ name: 'ม.5/1', grade: 5, room: 'อาคาร 3 ห้อง 301', homeroom: ['t1'] },
	{ name: 'ม.5/2', grade: 5, room: 'อาคาร 3 ห้อง 302', homeroom: ['t4', 't5'] },
	{ name: 'ม.6/1', grade: 6, room: 'อาคาร 4 ห้อง 401', homeroom: ['t6'] },
	{ name: 'ม.6/2', grade: 6, room: 'อาคาร 4 ห้อง 402', homeroom: ['t7', 't8'] }
];
const MALE_FIRST_NAMES = ['ณัฐวุฒิ', 'ภูมิพัฒน์', 'ธนกร', 'กิตติพัศ', 'ปกรณ์', 'ศุภกร', 'วรเมธ', 'ชยพล', 'พีรพัฒน์', 'อชิระ'];
const FEMALE_FIRST_NAMES = ['ณัฐธิดา', 'พิมพ์ชนก', 'ชนิดา', 'กัญญาณัฐ', 'ปุณยวีร์', 'ศิริกาญจน์', 'อริสา', 'ธัญชนก', 'มนัสนันท์', 'วรินทร'];
const LAST_NAMES = ['สุขสวัสดิ์', 'ทองดี', 'มีสุข', 'แสงทอง', 'วงศ์สวัสดิ์', 'ศรีวงศ์', 'จันทร์เพ็ญ', 'พรหมสุวรรณ', 'บุญเรือง', 'รัตนพันธ์', 'อินทร์แก้ว', 'เพชรรัตน์'];
const PERIODS = [1, 2, 3, 4, 5, 6, 7];

/** Demo subject list per grade (ม.4 → x31101, ม.5 → x32101, ม.6 → x33101). */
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
const composeDemoSubjects = (grades: number[]) =>
	grades.flatMap((grade) =>
		SUBJECT_GROUPS.map(([codePrefix, name]) => ({ grade, code: `${codePrefix}3${grade - 3}101`, name: `${name} ${grade - 3}` }))
	);

async function main() {
	await prisma.auditLog.deleteMany();
	await prisma.subject.deleteMany();
	await prisma.attendanceSession.deleteMany();
	await prisma.scheduleSlot.deleteMany();
	await prisma.student.deleteMany();
	await prisma.classroom.deleteMany();
	await prisma.teacher.deleteMany();
	await prisma.user.deleteMany();

	await prisma.user.create({
		data: { email: 'admin@school.ac.th', passwordHash: await Bun.password.hash(ADMIN_PASSWORD), role: 'ADMIN' }
	});

	const pinHash = await Bun.password.hash(TEACHER_PIN);
	const teacherIdByKey: Record<string, string> = {};
	const teachers = [];
	for (const teacherSeed of TEACHERS) {
		const createdTeacher = await prisma.teacher.create({ data: { name: teacherSeed.name, pinHash } });
		teacherIdByKey[teacherSeed.key] = createdTeacher.id;
		teachers.push({ ...teacherSeed, id: createdTeacher.id });
	}

	let nextStudentCode = 66001;
	for (const [classIndex, classSeed] of CLASSES.entries()) {
		const classroom = await prisma.classroom.create({
			data: {
				name: classSeed.name,
				grade: classSeed.grade,
				room: classSeed.room,
				homeroomTeachers: { connect: classSeed.homeroom.map((teacherKey) => ({ id: teacherIdByKey[teacherKey]! })) }
			}
		});

		const studentCount = 14 + Math.floor(random() * 5);
		const students = [];
		for (let number = 1; number <= studentCount; number++) {
			const isMale = number <= studentCount / 2;
			const firstNames = isMale ? MALE_FIRST_NAMES : FEMALE_FIRST_NAMES;
			students.push({
				code: String(nextStudentCode++),
				number,
				prefix: isMale ? 'นาย' : 'นางสาว',
				firstName: firstNames[Math.floor(random() * firstNames.length)]!,
				lastName: LAST_NAMES[Math.floor(random() * LAST_NAMES.length)]!,
				classroomId: classroom.id
			});
		}
		await prisma.student.createMany({ data: students });

		const slots = [];
		for (let day = 1; day <= 5; day++)
			for (const period of PERIODS) {
				if ((period + day + classIndex) % 6 === 0) {
					continue;
				}
				// + classIndex (not classIndex * 2) so no teacher is in two classrooms in the same period
				const teacher = teachers[(period * 3 + day * 5 + classIndex) % teachers.length]!;
				slots.push({
					classroomId: classroom.id,
					teacherId: teacher.id,
					subject: teacher.subject,
					day,
					period,
					room:
						teacher.subject === 'วิทยาการคำนวณ' ? 'ห้องคอมพิวเตอร์ 1' : teacher.subject === 'เคมี' ? 'ห้องปฏิบัติการเคมี' : classSeed.room
				});
			}
		await prisma.scheduleSlot.createMany({ data: slots });
	}

	const grades = [...new Set(CLASSES.map((classSeed) => classSeed.grade))];
	const { count: subjectCount } = await prisma.subject.createMany({ data: composeDemoSubjects(grades) });

	const [studentCount, slotCount] = await Promise.all([prisma.student.count(), prisma.scheduleSlot.count()]);
	console.log(
		`Seeded: ${TEACHERS.length} teachers, ${CLASSES.length} classrooms, ${studentCount} students, ${slotCount} slots, ${subjectCount} subjects`
	);
}

main()
	.catch((error) => {
		console.error(error);
		process.exit(1);
	})
	.finally(() => prisma.$disconnect());
