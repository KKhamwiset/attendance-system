// Seeds demo data (same data set as the UI prototype).
// Demo logins (development only):
//   admin@school.ac.th / admin1234
//   <any teacher email below> / teacher1234   e.g. somsri@school.ac.th
import { prisma, toDate, dateKey } from '../src/db';
import type { AttendanceStatus } from '../src/generated/prisma/client';

const ADMIN_PASSWORD = 'admin1234';
const TEACHER_PASSWORD = 'teacher1234';

let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const TEACHERS = [
	{ key: 't1', name: 'สมศรี ใจดี', email: 'somsri@school.ac.th', subject: 'คณิตศาสตร์', phone: '081-234-5678' },
	{ key: 't2', name: 'ประเสริฐ วงศ์ไทย', email: 'prasert@school.ac.th', subject: 'ภาษาไทย', phone: '082-111-2222' },
	{ key: 't3', name: 'Jennifer Moore', email: 'jennifer@school.ac.th', subject: 'ภาษาอังกฤษ', phone: '083-333-4444' },
	{ key: 't4', name: 'วิชัย ศรีสุข', email: 'wichai@school.ac.th', subject: 'ฟิสิกส์', phone: '084-555-6666' },
	{ key: 't5', name: 'มาลี พรหมมา', email: 'malee@school.ac.th', subject: 'เคมี', phone: '085-777-8888' },
	{ key: 't6', name: 'ธนพล แก้วมณี', email: 'thanaphon@school.ac.th', subject: 'ชีววิทยา', phone: '086-999-0000' },
	{ key: 't7', name: 'อรุณี ทองคำ', email: 'arunee@school.ac.th', subject: 'สังคมศึกษา', phone: '087-121-3434' },
	{ key: 't8', name: 'กิตติ บุญมา', email: 'kitti@school.ac.th', subject: 'วิทยาการคำนวณ', phone: '088-565-7878' }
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

async function main() {
	await prisma.attendance.deleteMany();
	await prisma.scheduleSlot.deleteMany();
	await prisma.student.deleteMany();
	await prisma.classroom.deleteMany();
	await prisma.teacher.deleteMany();
	await prisma.user.deleteMany();

	await prisma.user.create({
		data: { email: 'admin@school.ac.th', passwordHash: await Bun.password.hash(ADMIN_PASSWORD), role: 'ADMIN' }
	});

	const teacherHash = await Bun.password.hash(TEACHER_PASSWORD);
	const tId: Record<string, string> = {};
	const teachers = [];
	for (const t of TEACHERS) {
		const created = await prisma.teacher.create({
			data: {
				name: t.name,
				subject: t.subject,
				phone: t.phone,
				user: { create: { email: t.email, passwordHash: teacherHash, role: 'TEACHER' } }
			}
		});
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
				const t = teachers[(p * 3 + day * 5 + ci * 2) % teachers.length]!;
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

	// 10 school days of attendance history before today
	const allSlots = await prisma.scheduleSlot.findMany();
	const allStudents = await prisma.student.findMany();
	const rows: { slotId: string; studentId: string; date: Date; status: AttendanceStatus }[] = [];
	const d = new Date();
	let count = 0;
	while (count < 10) {
		d.setDate(d.getDate() - 1);
		const wd = d.getDay();
		if (wd === 0 || wd === 6) continue;
		count++;
		const date = toDate(dateKey(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))));
		for (const sl of allSlots.filter((s) => s.day === wd))
			for (const st of allStudents.filter((s) => s.classroomId === sl.classroomId)) {
				const r = rnd();
				const flaky = st.number % 7 === 3;
				const status: AttendanceStatus = r < (flaky ? 0.7 : 0.9) ? 'PRESENT' : r < 0.95 ? 'LATE' : r < 0.98 ? 'ABSENT' : 'LEAVE';
				rows.push({ slotId: sl.id, studentId: st.id, date, status });
			}
	}
	await prisma.attendance.createMany({ data: rows });

	console.log(`Seeded: ${TEACHERS.length} teachers, ${CLASSES.length} classrooms, ${allStudents.length} students, ${allSlots.length} slots, ${rows.length} attendance rows`);
}

main()
	.catch((e) => {
		console.error(e);
		process.exit(1);
	})
	.finally(() => prisma.$disconnect());
