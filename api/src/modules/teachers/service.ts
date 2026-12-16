import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { PIN_PATTERN, PIN_FORMAT_MESSAGE } from '../../shared/auth';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import { readImageUpload } from '../../shared/images';
import { teacherSelect, toTeacherDto } from '../../shared/mappers';
import { DEPARTMENT_LABELS, type CreateTeacherInput, type DepartmentInput, type UpdateTeacherInput } from './model';

const classroomNames = async (ids: string[]) =>
	(await prisma.classroom.findMany({ where: { id: { in: ids } }, select: { name: true }, orderBy: { name: 'asc' } }))
		.map((classroom) => classroom.name)
		.join(', ') || '–';
// "ค21101 (ม.1)": a code alone is not unique, the same code can exist in two grades
const subjectNames = async (ids: string[]) =>
	(await prisma.subject.findMany({ where: { id: { in: ids } }, select: { code: true, grade: true }, orderBy: [{ grade: 'asc' }, { code: 'asc' }] }))
		.map((subject) => `${subject.code} (ม.${subject.grade})`)
		.join(', ') || '–';
// One row per ฝ่าย; a repeated ฝ่าย keeps the last isHead.
const normalizeDepartments = (departments: DepartmentInput) => [
	...new Map(departments.map((entry) => [entry.department, { department: entry.department, isHead: entry.isHead ?? false }])).values()
];
// "บริหารงานวิชาการ (หัวหน้าฝ่าย), บริหารทั่วไป"
const departmentNames = (departments: { department: string; isHead: boolean }[]) =>
	[...departments]
		.sort((first, second) => first.department.localeCompare(second.department))
		.map((entry) => `${DEPARTMENT_LABELS[entry.department as keyof typeof DEPARTMENT_LABELS]}${entry.isHead ? ' (หัวหน้าฝ่าย)' : ''}`)
		.join(', ') || '–';

/** A random 4-digit PIN that is not easy to guess (no 1111, 1234, 4321). */
export function generateRandomPin() {
	for (;;) {
		const [value] = crypto.getRandomValues(new Uint32Array(1));
		const pin = String(value! % 10_000).padStart(4, '0');
		const steps = [...pin].slice(1).map((digit, index) => Number(digit) - Number(pin[index]));
		const isRepeated = steps.every((step) => step === 0);
		const isSequence = steps.every((step) => step === 1) || steps.every((step) => step === -1);
		if (!isRepeated && !isSequence) {
			return pin;
		}
	}
}

export abstract class TeacherService {
	static async create(actor: AuditActor, data: CreateTeacherInput) {
		if (!PIN_PATTERN.test(data.pin)) {
			throw new HttpError(400, PIN_FORMAT_MESSAGE);
		}
		const pinHash = await Bun.password.hash(data.pin);
		const departments = normalizeDepartments(data.departments ?? []);
		const createdTeacher = await prisma.$transaction(async (transaction) => {
			const teacher = await transaction.teacher.create({
				data: {
					name: data.name,
					pinHash,
					homerooms: { connect: data.homeroomClassroomIds.map((id) => ({ id })) },
					subjects: { connect: (data.subjectIds ?? []).map((id) => ({ id })) },
					departments: { create: departments }
				},
				select: teacherSelect
			});
			const homerooms = data.homeroomClassroomIds.length ? ` · ครูที่ปรึกษา ${await classroomNames(data.homeroomClassroomIds)}` : '';
			const subjects = data.subjectIds?.length ? ` · สอน ${await subjectNames(data.subjectIds)}` : '';
			const departmentText = departments.length ? ` · ฝ่าย ${departmentNames(departments)}` : '';
			await writeAuditLog(
				actor,
				{ action: 'teacher.create', summary: `เพิ่มครู ${teacher.name}${homerooms}${subjects}${departmentText}`, details: { teacherId: teacher.id } },
				transaction
			);
			return teacher;
		});
		return toTeacherDto(createdTeacher, true);
	}

	static async update(actor: AuditActor, id: string, data: UpdateTeacherInput) {
		const before = await prisma.teacher.findUniqueOrThrow({
			where: { id },
			select: {
				name: true,
				homerooms: { select: { id: true } },
				subjects: { select: { id: true } },
				departments: { select: { department: true, isHead: true } }
			}
		});
		const departments = data.departments && normalizeDepartments(data.departments);
		const updatedTeacher = await prisma.$transaction(async (transaction) => {
			if (departments) {
				await transaction.teacherDepartment.deleteMany({ where: { teacherId: id } });
				await transaction.teacherDepartment.createMany({ data: departments.map((entry) => ({ ...entry, teacherId: id })) });
			}
			const teacher = await transaction.teacher.update({
				where: { id },
				data: {
					...(data.name && { name: data.name }),
					...(data.homeroomClassroomIds && { homerooms: { set: data.homeroomClassroomIds.map((classroomId) => ({ id: classroomId })) } }),
					...(data.subjectIds && { subjects: { set: data.subjectIds.map((subjectId) => ({ id: subjectId })) } })
				},
				select: { ...teacherSelect, homerooms: { select: { id: true } } }
			});
			const changes: string[] = [];
			if (before.name !== teacher.name) {
				changes.push(`ชื่อ ${before.name} → ${teacher.name}`);
			}
			const beforeIds = before.homerooms.map((room) => room.id).sort();
			const afterIds = teacher.homerooms.map((room) => room.id).sort();
			if (beforeIds.join() !== afterIds.join()) {
				changes.push(`ห้องที่เป็นที่ปรึกษา ${await classroomNames(beforeIds)} → ${await classroomNames(afterIds)}`);
			}
			const beforeSubjectIds = before.subjects.map((subject) => subject.id).sort();
			const afterSubjectIds = teacher.subjects.map((subject) => subject.id).sort();
			if (beforeSubjectIds.join() !== afterSubjectIds.join()) {
				changes.push(`วิชาที่สอน ${await subjectNames(beforeSubjectIds)} → ${await subjectNames(afterSubjectIds)}`);
			}
			const beforeDepartments = departmentNames(before.departments);
			const afterDepartments = departmentNames(teacher.departments);
			if (beforeDepartments !== afterDepartments) {
				changes.push(`ฝ่าย ${beforeDepartments} → ${afterDepartments}`);
			}
			if (changes.length) {
				await writeAuditLog(
					actor,
					{ action: 'teacher.update', summary: `แก้ข้อมูลครู ${before.name}: ${changes.join(' · ')}`, details: { teacherId: id, changes } },
					transaction
				);
			}
			return teacher;
		});
		return toTeacherDto(updatedTeacher, true);
	}

	// Admin sets a new PIN: clears any lockout and signs the teacher out of every device.
	static async setPin(actor: AuditActor, id: string, pin: string) {
		if (!PIN_PATTERN.test(pin)) {
			throw new HttpError(400, PIN_FORMAT_MESSAGE);
		}
		const pinHash = await Bun.password.hash(pin);
		const updatedTeacher = await prisma.$transaction(async (transaction) => {
			const teacher = await transaction.teacher.update({
				where: { id },
				data: { pinHash, pinFailedCount: 0, pinLockedUntil: null },
				select: teacherSelect
			});
			await writeAuditLog(actor, { action: 'teacher.pin_reset', summary: `ตั้ง PIN ใหม่ให้ครู ${teacher.name}`, details: { teacherId: id } }, transaction);
			return teacher;
		});
		return toTeacherDto(updatedTeacher, true);
	}

	/** New random PINs for many teachers in one go; like setPin, each lockout is cleared and old sign-ins end. */
	static async generatePins(actor: AuditActor, teacherIds: string[]) {
		const uniqueIds = [...new Set(teacherIds)];
		const found = await prisma.teacher.findMany({ where: { id: { in: uniqueIds } }, select: { id: true } });
		if (found.length !== uniqueIds.length) {
			throw new HttpError(404, 'ไม่พบครูบางคนที่เลือก อาจถูกลบไปแล้ว กรุณารีเฟรชหน้าแล้วลองใหม่');
		}
		const pins = new Map(uniqueIds.map((id) => [id, generateRandomPin()]));
		const pinHashes = new Map(await Promise.all(uniqueIds.map(async (id) => [id, await Bun.password.hash(pins.get(id)!)] as const)));
		const updatedTeachers = await prisma.$transaction(async (transaction) => {
			const teachers = [];
			for (const id of uniqueIds) {
				teachers.push(
					await transaction.teacher.update({
						where: { id },
						data: { pinHash: pinHashes.get(id)!, pinFailedCount: 0, pinLockedUntil: null },
						select: teacherSelect
					})
				);
			}
			await writeAuditLog(
				actor,
				{
					action: 'teacher.pin_reset',
					summary: `ตั้ง PIN ใหม่ให้ครู ${teachers.length} คนพร้อมกัน`,
					details: { teacherIds: uniqueIds, names: teachers.map((teacher) => teacher.name) }
				},
				transaction
			);
			return teachers;
		});
		return updatedTeachers.map((teacher) => ({ teacher: toTeacherDto(teacher, true), pin: pins.get(teacher.id)! }));
	}

	static async uploadAvatar(id: string, file: File) {
		const { bytes, mimeType } = await readImageUpload(file);
		const updatedTeacher = await prisma.teacher.update({
			where: { id },
			data: { avatar: bytes, avatarMimeType: mimeType },
			select: teacherSelect
		});
		return toTeacherDto(updatedTeacher, true);
	}

	static async removeAvatar(id: string) {
		const updatedTeacher = await prisma.teacher.update({
			where: { id },
			data: { avatar: null, avatarMimeType: null },
			select: teacherSelect
		});
		return toTeacherDto(updatedTeacher, true);
	}

	static async remove(actor: AuditActor, id: string) {
		await prisma.$transaction(async (transaction) => {
			// Slots get teacherId = null and sessions recordedBy = null; the log keeps the name.
			const teacher = await transaction.teacher.delete({ where: { id }, select: { name: true } });
			await writeAuditLog(actor, { action: 'teacher.delete', summary: `ลบครู ${teacher.name}`, details: { teacherId: id } }, transaction);
		});
		return { ok: true };
	}
}
