import { prisma, toDateKey, toDbDate } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import { formatThaiDate } from '../../shared/format';
import type { CreateHolidayInput, CreateTermInput, PromoteInput, UpdateTermInput } from './model';

function toTermDto(term: { id: string; year: number; semester: number; name: string; startDate: Date; endDate: Date; isActive: boolean }) {
	return {
		id: term.id,
		year: term.year,
		semester: term.semester,
		name: term.name,
		startDate: toDateKey(term.startDate),
		endDate: toDateKey(term.endDate),
		isActive: term.isActive
	};
}

function toHolidayDto(holiday: { id: string; date: Date; name: string }) {
	return {
		id: holiday.id,
		date: toDateKey(holiday.date),
		name: holiday.name
	};
}

/** "ม.1/2" with grade 1 -> target room name "ม.2/2" for grade 2. */
function buildPromotedRoomName(sourceName: string, sourceGrade: number) {
	const nextGrade = sourceGrade + 1;
	const match = sourceName.trim().match(/^ม\.?\d+(\/.*)$/);
	if (match) {
		return `ม.${nextGrade}${match[1]}`;
	}
	return `ม.${nextGrade}/${sourceName.trim()}`;
}

export abstract class CalendarService {
	static async getPublicCalendar() {
		const [terms, holidays] = await Promise.all([
			prisma.academicTerm.findMany({ orderBy: [{ year: 'desc' }, { semester: 'desc' }] }),
			prisma.schoolHoliday.findMany({ orderBy: { date: 'asc' } })
		]);
		return {
			terms: terms.map(toTermDto),
			holidays: holidays.map(toHolidayDto)
		};
	}

	static async createTerm(actor: AuditActor, body: CreateTermInput) {
		const startDate = toDbDate(body.startDate);
		const endDate = toDbDate(body.endDate);
		if (startDate > endDate) {
			throw new HttpError(400, 'วันเปิดภาคเรียนต้องไม่หลังวันปิดภาคเรียน');
		}
		const name = body.name?.trim() || `ภาคเรียนที่ ${body.semester}/${body.year}`;
		const existingCount = await prisma.academicTerm.count();
		const isActive = body.isActive ?? existingCount === 0;

		const created = await prisma.$transaction(async (transaction) => {
			if (isActive) {
				await transaction.academicTerm.updateMany({ where: { isActive: true }, data: { isActive: false } });
			}
			const term = await transaction.academicTerm.create({
				data: { year: body.year, semester: body.semester, name, startDate, endDate, isActive }
			});
			await writeAuditLog(
				actor,
				{
					action: 'calendar.term_save',
					summary: `เพิ่ม${term.name} (${formatThaiDate(startDate)} – ${formatThaiDate(endDate)})${term.isActive ? ' · ภาคเรียนปัจจุบัน' : ''}`
				},
				transaction
			);
			return term;
		});
		return toTermDto(created);
	}

	static async updateTerm(actor: AuditActor, id: string, body: UpdateTermInput) {
		const before = await prisma.academicTerm.findUniqueOrThrow({ where: { id } });
		const nextYear = body.year ?? before.year;
		const nextSemester = body.semester ?? before.semester;
		const nextName = body.name !== undefined ? body.name.trim() || `ภาคเรียนที่ ${nextSemester}/${nextYear}` : before.name;
		const nextStartDate = body.startDate ? toDbDate(body.startDate) : before.startDate;
		const nextEndDate = body.endDate ? toDbDate(body.endDate) : before.endDate;
		if (nextStartDate > nextEndDate) {
			throw new HttpError(400, 'วันเปิดภาคเรียนต้องไม่หลังวันปิดภาคเรียน');
		}
		const nextIsActive = body.isActive ?? before.isActive;

		const updated = await prisma.$transaction(async (transaction) => {
			if (nextIsActive) {
				await transaction.academicTerm.updateMany({ where: { id: { not: id }, isActive: true }, data: { isActive: false } });
			}
			const term = await transaction.academicTerm.update({
				where: { id },
				data: {
					year: nextYear,
					semester: nextSemester,
					name: nextName,
					startDate: nextStartDate,
					endDate: nextEndDate,
					isActive: nextIsActive
				}
			});
			const activeNote = !before.isActive && term.isActive ? ' (ตั้งเป็นภาคเรียนปัจจุบัน)' : '';
			await writeAuditLog(
				actor,
				{
					action: 'calendar.term_save',
					summary: `แก้ไข${term.name}${activeNote}: ${formatThaiDate(nextStartDate)} – ${formatThaiDate(nextEndDate)}`
				},
				transaction
			);
			return term;
		});
		return toTermDto(updated);
	}

	static async removeTerm(actor: AuditActor, id: string) {
		await prisma.$transaction(async (transaction) => {
			const term = await transaction.academicTerm.delete({ where: { id } });
			await writeAuditLog(
				actor,
				{
					action: 'calendar.term_delete',
					summary: `ลบ${term.name}`
				},
				transaction
			);
		});
		return { ok: true };
	}

	static async createHoliday(actor: AuditActor, body: CreateHolidayInput) {
		const date = toDbDate(body.date);
		const name = body.name.trim();
		if (!name) {
			throw new HttpError(400, 'กรุณากรอกชื่อวันหยุด');
		}
		const holiday = await prisma.$transaction(async (transaction) => {
			const saved = await transaction.schoolHoliday.upsert({
				where: { date },
				create: { date, name },
				update: { name }
			});
			await writeAuditLog(
				actor,
				{
					action: 'calendar.holiday_save',
					summary: `ตั้งวันหยุดโรงเรียน ${formatThaiDate(date)}: ${name}`
				},
				transaction
			);
			return saved;
		});
		return toHolidayDto(holiday);
	}

	static async removeHoliday(actor: AuditActor, id: string) {
		await prisma.$transaction(async (transaction) => {
			const holiday = await transaction.schoolHoliday.delete({ where: { id } });
			await writeAuditLog(
				actor,
				{
					action: 'calendar.holiday_delete',
					summary: `ลบวันหยุดโรงเรียน ${formatThaiDate(holiday.date)}: ${holiday.name}`
				},
				transaction
			);
		});
		return { ok: true };
	}

	/** Preview how many active students will promote per grade and which rooms will be auto-created. */
	static async previewPromotion() {
		const classrooms = await prisma.classroom.findMany({
			select: {
				id: true,
				name: true,
				grade: true,
				_count: { select: { students: { where: { status: 'ACTIVE' } } } }
			},
			orderBy: [{ grade: 'asc' }, { name: 'asc' }]
		});

		const existingRoomNames = new Set(classrooms.map((classroom) => classroom.name));
		const byGradeMap = new Map<number, { fromGrade: number; toGrade: number | null; studentCount: number; roomCount: number }>();
		const roomsToCreate = new Set<string>();

		for (const classroom of classrooms) {
			const activeCount = classroom._count.students;
			if (activeCount === 0) {
				continue;
			}
			const toGrade = classroom.grade >= 6 ? null : classroom.grade + 1;
			const existing = byGradeMap.get(classroom.grade) ?? {
				fromGrade: classroom.grade,
				toGrade,
				studentCount: 0,
				roomCount: 0
			};
			existing.studentCount += activeCount;
			existing.roomCount += 1;
			byGradeMap.set(classroom.grade, existing);

			if (toGrade !== null) {
				const targetName = buildPromotedRoomName(classroom.name, classroom.grade);
				if (!existingRoomNames.has(targetName)) {
					roomsToCreate.add(targetName);
				}
			}
		}

		const byGrade = [...byGradeMap.values()].sort((first, second) => first.fromGrade - second.fromGrade);
		const graduatingCount = byGrade.find((row) => row.toGrade === null)?.studentCount ?? 0;
		const promotingCount = byGrade.filter((row) => row.toGrade !== null).reduce((sum, row) => sum + row.studentCount, 0);

		return {
			byGrade,
			promotingCount,
			graduatingCount,
			roomsToCreate: [...roomsToCreate].sort((first, second) => first.localeCompare(second, 'th', { numeric: true }))
		};
	}

	/**
	 * Promote all active students one grade up (processing ม.6 -> ม.1 top-down to avoid collisions):
	 * - ม.6 active students are archived as GRADUATED (history intact).
	 * - ม.1..ม.5 active students move into the matching room in grade + 1 (creating missing rooms if needed).
	 */
	static async runPromotion(actor: AuditActor, body: PromoteInput) {
		return prisma.$transaction(async (transaction) => {
			const classrooms = await transaction.classroom.findMany({
				select: { id: true, name: true, grade: true },
				orderBy: [{ grade: 'desc' }, { name: 'asc' }]
			});
			const classroomByName = new Map(classrooms.map((classroom) => [classroom.name, classroom]));
			const createdRooms: string[] = [];
			let graduatedCount = 0;
			let promotedCount = 0;

			// Process highest grade first (6 -> 1) so newly promoted students are never promoted twice in the same run.
			for (let grade = 6; grade >= 1; grade--) {
				const gradeClassrooms = classrooms.filter((classroom) => classroom.grade === grade);
				if (!gradeClassrooms.length) {
					continue;
				}
				if (grade === 6) {
					const graduated = await transaction.student.updateMany({
						where: {
							classroomId: { in: gradeClassrooms.map((classroom) => classroom.id) },
							status: 'ACTIVE'
						},
						data: { status: 'GRADUATED', graduatedYear: body.academicYear }
					});
					graduatedCount += graduated.count;
					continue;
				}

				for (const sourceRoom of gradeClassrooms) {
					const activeCount = await transaction.student.count({
						where: { classroomId: sourceRoom.id, status: 'ACTIVE' }
					});
					if (activeCount === 0) {
						continue;
					}
					const targetName = buildPromotedRoomName(sourceRoom.name, grade);
					let targetRoom = classroomByName.get(targetName);
					if (!targetRoom) {
						targetRoom = await transaction.classroom.create({
							data: { name: targetName, grade: grade + 1, room: '–' },
							select: { id: true, name: true, grade: true }
						});
						classroomByName.set(targetName, targetRoom);
						createdRooms.push(targetName);
					}
					const moved = await transaction.student.updateMany({
						where: { classroomId: sourceRoom.id, status: 'ACTIVE' },
						data: { classroomId: targetRoom.id }
					});
					promotedCount += moved.count;
				}
			}

			if (promotedCount === 0 && graduatedCount === 0) {
				throw new HttpError(400, 'ไม่มีนักเรียนที่กำลังศึกษาสำหรับเลื่อนชั้น');
			}

			const parts = [
				...(promotedCount ? [`เลื่อนชั้น ${promotedCount} คน`] : []),
				...(graduatedCount ? [`จบ ม.6 จำนวน ${graduatedCount} คน`] : []),
				...(createdRooms.length ? [`สร้างห้องใหม่ ${createdRooms.length} ห้อง`] : [])
			];
			await writeAuditLog(
				actor,
				{
					action: 'student.promote',
					summary: `เลื่อนชั้นเรียนสิ้นปีการศึกษา ${body.academicYear}: ${parts.join(' · ')}`,
					details: { academicYear: body.academicYear, promotedCount, graduatedCount, createdRooms }
				},
				transaction
			);

			return { promotedCount, graduatedCount, createdRooms };
		});
	}
}
