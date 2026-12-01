import { prisma } from '../../shared/db';
import { HttpError, PIN_PATTERN, PIN_FORMAT_MESSAGE } from '../../shared/auth';
import { toTeacherDto } from '../../shared/mappers';
import type { CreateTeacherInput, UpdateTeacherInput } from './model';

export abstract class TeacherService {
	static async create(data: CreateTeacherInput) {
		if (!PIN_PATTERN.test(data.pin)) throw new HttpError(400, PIN_FORMAT_MESSAGE);
		const createdTeacher = await prisma.teacher.create({
			data: {
				name: data.name,
				pinHash: await Bun.password.hash(data.pin),
				homerooms: { connect: data.homeroomClassroomIds.map((id) => ({ id })) }
			}
		});
		return toTeacherDto(createdTeacher, true);
	}

	static async update(id: string, data: UpdateTeacherInput) {
		const updatedTeacher = await prisma.teacher.update({
			where: { id },
			data: {
				...(data.name && { name: data.name }),
				...(data.homeroomClassroomIds && { homerooms: { set: data.homeroomClassroomIds.map((classroomId) => ({ id: classroomId })) } })
			}
		});
		return toTeacherDto(updatedTeacher, true);
	}

	// Admin sets a new PIN: clears any lockout and signs the teacher out of every device.
	static async setPin(id: string, pin: string) {
		if (!PIN_PATTERN.test(pin)) throw new HttpError(400, PIN_FORMAT_MESSAGE);
		const updatedTeacher = await prisma.teacher.update({
			where: { id },
			data: { pinHash: await Bun.password.hash(pin), pinFailedCount: 0, pinLockedUntil: null }
		});
		return toTeacherDto(updatedTeacher, true);
	}

	static async remove(id: string) {
		await prisma.teacher.delete({ where: { id } }); // slots get teacherId = null, sessions recordedBy = null
		return { ok: true };
	}
}
