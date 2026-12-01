import { prisma } from '../../shared/db';
import { classroomInclude, teacherSelect, toClassroomDto, toTeacherDto } from '../../shared/mappers';

export abstract class ScheduleService {
	static async getSchedule(isAdmin: boolean) {
		const [teachers, classrooms, slots] = await Promise.all([
			prisma.teacher.findMany({ select: teacherSelect, orderBy: { name: 'asc' } }),
			prisma.classroom.findMany({ include: classroomInclude, orderBy: { name: 'asc' } }),
			prisma.scheduleSlot.findMany()
		]);
		return {
			teachers: teachers.map((teacher) => toTeacherDto(teacher, isAdmin)),
			classrooms: classrooms.map(toClassroomDto),
			slots
		};
	}
}
