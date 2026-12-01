// Seeds demo data (same data set as the UI prototype).
// Demo logins (development only):
//   admin: admin@school.ac.th / admin1234
//   teachers: pick a name on the login page, PIN 1234
// With NODE_ENV=production teachers get no PIN (the admin sets each one), so nothing guessable ships.
import { prisma } from '../src/db';

const ADMIN_PASSWORD = 'admin1234';
const TEACHER_PIN = process.env.NODE_ENV === 'production' ? null : '1234';

let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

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
const FIRST_M = ['ณัฐวุฒิ', 'ภูมิพัฒน์', 'ธนกร', 'กิตติพัศ', 'ปกรณ์', 'ศุภกร', 'วรเมธ', 'ชยพล', 'พีรพัฒน์', 'อชิระ'];
const FIRST_F = ['ณัฐธิดา', 'พิมพ์ชนก', 'ชนิดา', 'กัญญาณัฐ', 'ปุณยวีร์', 'ศิริกาญจน์', 'อริสา', 'ธัญชนก', 'มนัสนันท์', 'วรินทร'];
const LAST = ['สุขสวัสดิ์', 'ทองดี', 'มีสุข', 'แสงทอง', 'วงศ์สวัสดิ์', 'ศรีวงศ์', 'จันทร์เพ็ญ', 'พรหมสุวรรณ', 'บุญเรือง', 'รัตนพันธ์', 'อินทร์แก้ว', 'เพชรรัตน์'];
const PERIODS = [1, 2, 3, 4, 5, 6, 7];

/** Demo subject list per grade (ม.4 → x31101, ม.5 → x32101, ม.6 → x33101). */
const SUBJECT_BASE = [
	['ท', 'ภาษาไทย'],
	['ค', 'คณิตศาสตร์'],
	['ว', 'วิทยาศาสตร์'],
	['ส', 'สังคมศึกษา'],
	['พ', 'สุขศึกษาและพลศึกษา'],
	['ศ', 'ศิลปะ'],
	['ง', 'การงานอาชีพ'],
	['อ', 'ภาษาอังกฤษ']
] as const;
const demoSubjects = (grades: number[]) =>
	grades.flatMap((grade) => SUBJECT_BASE.map(([p, name]) => ({ grade, code: `${p}3${grade - 3}101`, name: `${name} ${grade - 3}` })));

async function main() {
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

	const pinHash = TEACHER_PIN ? await Bun.password.hash(TEACHER_PIN) : null;
	const tId: Record<string, string> = {};
	const teachers = [];
	for (const t of TEACHERS) {
		const created = await prisma.teacher.create({ data: { name: t.name, pinHash } });
		tId[t.key] = created.id;
		teachers.push({ ...t, id: created.id });
	}

	let code = 66001;
	for (const [ci, c] of CLASSES.entries()) {
		const cls = await prisma.classroom.create({
			data: {
				name: c.name,
				grade: c.grade,
				room: c.room,
				homeroomTeachers: { connect: c.homeroom.map((k) => ({ id: tId[k]! })) }
			}
		});

		const n = 14 + Math.floor(rnd() * 5);
		const students = [];
		for (let i = 1; i <= n; i++) {
			const male = i <= n / 2;
			const pool = male ? FIRST_M : FIRST_F;
			students.push({
				code: String(code++),
				number: i,
				prefix: male ? 'นาย' : 'นางสาว',
				firstName: pool[Math.floor(rnd() * pool.length)]!,
				lastName: LAST[Math.floor(rnd() * LAST.length)]!,
				classroomId: cls.id
			});
		}
		await prisma.student.createMany({ data: students });

		const slots = [];
		for (let day = 1; day <= 5; day++)
			for (const p of PERIODS) {
				if ((p + day + ci) % 6 === 0) continue;
				// + ci (not ci * 2) so no teacher is in two classrooms in the same period
				const t = teachers[(p * 3 + day * 5 + ci) % teachers.length]!;
				slots.push({
					classroomId: cls.id,
					teacherId: t.id,
					subject: t.subject,
					day,
					period: p,
					room: t.subject === 'วิทยาการคำนวณ' ? 'ห้องคอมพิวเตอร์ 1' : t.subject === 'เคมี' ? 'ห้องปฏิบัติการเคมี' : c.room
				});
			}
		await prisma.scheduleSlot.createMany({ data: slots });
	}

	const { count: subjects } = await prisma.subject.createMany({ data: demoSubjects([...new Set(CLASSES.map((c) => c.grade))]) });

	const [students, slots] = await Promise.all([prisma.student.count(), prisma.scheduleSlot.count()]);
	console.log(`Seeded: ${TEACHERS.length} teachers, ${CLASSES.length} classrooms, ${students} students, ${slots} slots, ${subjects} subjects`);
}

main()
	.catch((e) => {
		console.error(e);
		process.exit(1);
	})
	.finally(() => prisma.$disconnect());
