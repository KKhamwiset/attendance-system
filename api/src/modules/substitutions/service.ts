import { prisma, toDateKey, toDbDate } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { requireAdmin, requireTeacher, type AuthUser } from '../../shared/auth';
import { writeAuditLog } from '../../shared/audit';
import { formatThaiDate } from '../../shared/format';
import { weekdayOf } from '../staff-leaves/service';

const DAY_MS = 24 * 60 * 60 * 1000;
const todayKey = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });

const substitutionInclude = {
	classroom: { select: { id: true, name: true } },
	substituteTeacher: { select: { id: true, name: true } },
	absentTeacher: { select: { id: true, name: true } }
} as const;

type Candidate = { teacherId: string; name: string; weeklyPeriods: number; recentSubstitutions: number; sameSubject: boolean; reason: string };

/** Teachers on approved leave on this date. */
async function teachersOnLeave(date: Date) {
	return prisma.staffLeave.findMany({
		where: { status: 'APPROVED', startDate: { lte: date }, endDate: { gte: date } },
		include: { teacher: { select: { id: true, name: true } } }
	});
}

/**
 * Teachers who could take this period: not on leave, not teaching in the timetable at that weekday and period, and not
 * already substituting somewhere else then. Best first: teaches the same subject, then the lightest weekly load, then
 * the fewest substitutions in the last 30 days (so the extra periods are shared fairly).
 */
async function rankCandidates(date: Date, period: number, subject: string, ignoreSubstitutionId?: string): Promise<Candidate[]> {
	const weekday = weekdayOf(date);
	const [teachers, leaves, busySlots, busySubs, loads, recent] = await Promise.all([
		prisma.teacher.findMany({ select: { id: true, name: true, subjects: { select: { code: true, name: true } } } }),
		teachersOnLeave(date),
		prisma.scheduleSlot.findMany({ where: { day: weekday, period, teacherId: { not: null } }, select: { teacherId: true } }),
		prisma.substitution.findMany({ where: { date, period, id: ignoreSubstitutionId ? { not: ignoreSubstitutionId } : undefined }, select: { substituteTeacherId: true } }),
		prisma.scheduleSlot.groupBy({ by: ['teacherId'], _count: { _all: true }, where: { teacherId: { not: null } } }),
		prisma.substitution.groupBy({
			by: ['substituteTeacherId'],
			_count: { _all: true },
			where: { date: { gte: new Date(date.getTime() - 30 * DAY_MS), lte: date } }
		})
	]);
	const busy = new Set<string>([
		...leaves.map((leave) => leave.teacherId),
		...busySlots.map((slot) => slot.teacherId!),
		...busySubs.map((sub) => sub.substituteTeacherId)
	]);
	const loadOf = new Map(loads.map((row) => [row.teacherId!, row._count._all]));
	const recentOf = new Map(recent.map((row) => [row.substituteTeacherId, row._count._all]));
	const subjectText = subject.toLowerCase();

	return teachers
		.filter((teacher) => !busy.has(teacher.id))
		.map((teacher) => {
			const sameSubject = teacher.subjects.some(
				(item) => (item.code && subjectText.includes(item.code.toLowerCase())) || (item.name && subjectText.includes(item.name.toLowerCase()))
			);
			const weeklyPeriods = loadOf.get(teacher.id) ?? 0;
			const recentSubstitutions = recentOf.get(teacher.id) ?? 0;
			const reasons = [sameSubject ? 'สอนวิชาเดียวกัน' : 'ว่างคาบนี้', `สอน ${weeklyPeriods} คาบ/สัปดาห์`];
			if (recentSubstitutions) {
				reasons.push(`สอนแทนไปแล้ว ${recentSubstitutions} คาบใน 30 วัน`);
			}
			return { teacherId: teacher.id, name: teacher.name, weeklyPeriods, recentSubstitutions, sameSubject, reason: reasons.join(' · ') };
		})
		.sort(
			(first, second) =>
				Number(second.sameSubject) - Number(first.sameSubject) ||
				first.weeklyPeriods + first.recentSubstitutions - (second.weeklyPeriods + second.recentSubstitutions) ||
				first.name.localeCompare(second.name, 'th')
		);
}

export abstract class SubstitutionService {
	/** One day: who is away, which periods need someone (from the timetable), and who was assigned. */
	static async day(user: AuthUser | null, dateKey: string) {
		requireAdmin(user);
		const date = toDbDate(dateKey);
		const weekday = weekdayOf(date);
		const [leaves, existing] = await Promise.all([
			teachersOnLeave(date),
			prisma.substitution.findMany({ where: { date }, include: substitutionInclude, orderBy: [{ period: 'asc' }] })
		]);
		const absentIds = leaves.map((leave) => leave.teacherId);
		const slots =
			absentIds.length && weekday >= 1 && weekday <= 5
				? await prisma.scheduleSlot.findMany({
						where: { teacherId: { in: absentIds }, day: weekday },
						include: { classroom: { select: { id: true, name: true } }, teacher: { select: { id: true, name: true } } },
						orderBy: [{ period: 'asc' }]
					})
				: [];

		const assignedByKey = new Map(existing.map((sub) => [`${sub.classroomId}:${sub.period}`, sub]));
		const periods = [];
		for (const slot of slots) {
			const assigned = assignedByKey.get(`${slot.classroomId}:${slot.period}`);
			assignedByKey.delete(`${slot.classroomId}:${slot.period}`);
			periods.push({
				period: slot.period,
				classroom: slot.classroom,
				subject: slot.subject,
				absentTeacher: slot.teacher,
				fromTimetable: true,
				substitution: assigned ? { id: assigned.id, teacher: assigned.substituteTeacher } : null,
				candidates: assigned ? [] : (await rankCandidates(date, slot.period, slot.subject)).slice(0, 3)
			});
		}
		// Periods the admin added by hand (no timetable row for them)
		for (const sub of assignedByKey.values()) {
			periods.push({
				period: sub.period,
				classroom: sub.classroom,
				subject: sub.subject,
				absentTeacher: sub.absentTeacher,
				fromTimetable: false,
				substitution: { id: sub.id, teacher: sub.substituteTeacher },
				candidates: []
			});
		}
		periods.sort((first, second) => first.period - second.period || first.classroom.name.localeCompare(second.classroom.name, 'th'));

		return {
			date: dateKey,
			weekday,
			hasTimetable: (await prisma.scheduleSlot.count()) > 0,
			teachersAway: leaves.map((leave) => ({ teacherId: leave.teacherId, name: leave.teacher.name, type: leave.type, reason: leave.reason })),
			periods
		};
	}

	static async candidates(user: AuthUser | null, dateKey: string, period: number, subject = '') {
		requireAdmin(user);
		return (await rankCandidates(toDbDate(dateKey), period, subject)).slice(0, 8);
	}

	/** A teacher's own substitute periods from today for two weeks. */
	static async mine(user: AuthUser | null) {
		const teacher = requireTeacher(user);
		const from = toDbDate(todayKey());
		const rows = await prisma.substitution.findMany({
			where: { substituteTeacherId: teacher.teacherId, date: { gte: from, lte: new Date(from.getTime() + 14 * DAY_MS) } },
			include: substitutionInclude,
			orderBy: [{ date: 'asc' }, { period: 'asc' }]
		});
		return rows.map((row) => ({
			id: row.id,
			date: toDateKey(row.date),
			period: row.period,
			classroom: row.classroom,
			subject: row.subject,
			absentTeacher: row.absentTeacher
		}));
	}

	static async assign(
		user: AuthUser | null,
		body: { date: string; period: number; classroomId: string; subject: string; absentTeacherId?: string | null; substituteTeacherId: string }
	) {
		const actor = requireAdmin(user);
		const date = toDbDate(body.date);
		const subject = body.subject.trim();
		const existing = await prisma.substitution.findUnique({
			where: { classroomId_date_period: { classroomId: body.classroomId, date, period: body.period } },
			select: { id: true }
		});
		const free = await rankCandidates(date, body.period, subject, existing?.id);
		if (!free.some((candidate) => candidate.teacherId === body.substituteTeacherId)) {
			throw new HttpError(409, 'ครูคนนี้ไม่ว่างในคาบนี้ (ลา มีสอน หรือสอนแทนห้องอื่นอยู่แล้ว)');
		}
		const row = await prisma.$transaction(async (transaction) => {
			const saved = await transaction.substitution.upsert({
				where: { classroomId_date_period: { classroomId: body.classroomId, date, period: body.period } },
				create: {
					date,
					period: body.period,
					classroomId: body.classroomId,
					subject,
					absentTeacherId: body.absentTeacherId ?? null,
					substituteTeacherId: body.substituteTeacherId,
					assignedByName: actor.name
				},
				update: { subject, absentTeacherId: body.absentTeacherId ?? null, substituteTeacherId: body.substituteTeacherId, assignedByName: actor.name },
				include: substitutionInclude
			});
			await writeAuditLog(
				actor,
				{
					action: 'substitution.assign',
					summary: `ให้${saved.substituteTeacher.name}สอนแทน ห้อง ${saved.classroom.name} คาบ ${saved.period} (${subject}) ${formatThaiDate(date)}`,
					classroomId: saved.classroomId,
					details: { substitutionId: saved.id }
				},
				transaction
			);
			return saved;
		});
		return { id: row.id, teacher: row.substituteTeacher };
	}

	static async remove(user: AuthUser | null, id: string) {
		const actor = requireAdmin(user);
		const existing = await prisma.substitution.findUnique({ where: { id }, include: substitutionInclude });
		if (!existing) {
			throw new HttpError(404, 'ไม่พบรายการสอนแทน');
		}
		await prisma.$transaction(async (transaction) => {
			await transaction.substitution.delete({ where: { id } });
			await writeAuditLog(
				actor,
				{
					action: 'substitution.remove',
					summary: `ยกเลิกสอนแทนของ${existing.substituteTeacher.name} ห้อง ${existing.classroom.name} คาบ ${existing.period} ${formatThaiDate(existing.date)}`,
					classroomId: existing.classroomId,
					details: { substitutionId: id }
				},
				transaction
			);
		});
		return { ok: true };
	}
}

