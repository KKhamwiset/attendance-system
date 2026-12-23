import { prisma, toDbDate } from '../../shared/db';
import { requireAdmin, type AuthUser } from '../../shared/auth';
import { studentFullName } from '../../shared/format';
import { ReportService } from '../reports/service';
import { SubstitutionService } from '../substitutions/service';
import { BudgetService } from '../budget/service';
import { STAFF_LEAVE_TYPE_LABELS } from '../staff-leaves/service';

const DAY_MS = 24 * 60 * 60 * 1000;
export const bangkokTodayKey = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });

/**
 * The director's one-page view of today across the four departments. Every number here comes from the database;
 * the AI brief and the "ask" box read this same object, so they can only talk about what the page shows.
 */
export abstract class DashboardService {
	static async overview(user: AuthUser | null) {
		const admin = requireAdmin(user);
		const dateKey = bangkokTodayKey();
		const date = toDbDate(dateKey);
		const weekAgo = new Date(date.getTime() - 6 * DAY_MS);

		const [classrooms, sessions, gateCheckIns, teacherCount, teacherCheckIns, staffLeavesToday, pendingStudentLeaves, pendingStaffLeaves, deductions] =
			await Promise.all([
				prisma.classroom.findMany({
					select: { id: true, name: true, grade: true, room: true, _count: { select: { students: { where: { status: 'ACTIVE' } } } } },
					orderBy: [{ grade: 'asc' }, { room: 'asc' }]
				}),
				prisma.attendanceSession.findMany({ where: { date }, select: { classroomId: true, period: true, records: { select: { status: true } } } }),
				prisma.gateCheckIn.count({ where: { date } }),
				prisma.teacher.count(),
				prisma.teacherCheckIn.findMany({ where: { date }, select: { status: true } }),
				prisma.staffLeave.findMany({
					where: { status: 'APPROVED', startDate: { lte: date }, endDate: { gte: date } },
					select: { type: true, teacher: { select: { name: true } } }
				}),
				prisma.leaveRequest.count({ where: { status: 'PENDING' } }),
				prisma.staffLeave.count({ where: { status: 'PENDING' } }),
				prisma.behaviorRecord.count({ where: { points: { lt: 0 }, date: { gte: weekAgo, lte: date } } })
			]);

		// Each room's count for the day comes from its homeroom check (period 0), or its first period when there is none.
		const firstSessionByRoom = new Map<string, (typeof sessions)[number]>();
		for (const session of sessions) {
			const current = firstSessionByRoom.get(session.classroomId);
			if (!current || session.period < current.period) {
				firstSessionByRoom.set(session.classroomId, session);
			}
		}
		const rooms = classrooms.map((classroom) => {
			const session = firstSessionByRoom.get(classroom.id);
			const counts = { present: 0, late: 0, absent: 0, leave: 0 };
			for (const record of session?.records ?? []) {
				counts[record.status.toLowerCase() as keyof typeof counts] += 1;
			}
			const checked = session ? session.records.length : 0;
			return {
				id: classroom.id,
				name: classroom.name,
				students: classroom._count.students,
				checked: Boolean(session),
				...counts,
				rate: checked ? Math.round(((counts.present + counts.late) / checked) * 1000) / 10 : null
			};
		});
		const checkedRooms = rooms.filter((room) => room.checked);
		const sum = (key: 'present' | 'late' | 'absent' | 'leave') => checkedRooms.reduce((total, room) => total + room[key], 0);
		const checkedStudents = sum('present') + sum('late') + sum('absent') + sum('leave');

		const [atRisk, substitutionDay, budget] = await Promise.all([
			ReportService.getAtRiskReport({}),
			SubstitutionService.day(admin, dateKey),
			BudgetService.list(admin)
		]);

		return {
			date: dateKey,
			students: {
				total: classrooms.reduce((total, classroom) => total + classroom._count.students, 0),
				roomsChecked: checkedRooms.length,
				rooms: classrooms.length,
				present: sum('present'),
				late: sum('late'),
				absent: sum('absent'),
				leave: sum('leave'),
				rate: checkedStudents ? Math.round(((sum('present') + sum('late')) / checkedStudents) * 1000) / 10 : null,
				gateCheckIns
			},
			rooms,
			teachers: {
				total: teacherCount,
				checkedIn: teacherCheckIns.length,
				late: teacherCheckIns.filter((checkIn) => checkIn.status === 'LATE').length,
				away: staffLeavesToday.map((leave) => ({ name: leave.teacher.name, type: STAFF_LEAVE_TYPE_LABELS[leave.type] }))
			},
			substitutions: {
				needed: substitutionDay.periods.length,
				unassigned: substitutionDay.periods.filter((period) => !period.substitution).length
			},
			pending: { studentLeaves: pendingStudentLeaves, staffLeaves: pendingStaffLeaves },
			behaviorDeductionsThisWeek: deductions,
			atRisk: {
				termName: atRisk.termName,
				risk: atRisk.summary.totalRiskStudents,
				warning: atRisk.summary.totalWarningStudents,
				top: atRisk.students.slice(0, 5).map((entry) => ({
					studentId: entry.student.id,
					name: studentFullName(entry.student),
					classroom: entry.student.classroom.name,
					worstRate: entry.worstRate,
					absentCount: entry.absentCount,
					lateCount: entry.lateCount
				}))
			},
			budget: {
				fiscalYear: budget.fiscalYear,
				totalBudget: budget.totalBudget,
				totalSpent: budget.totalSpent,
				projects: budget.projects.length,
				alerts: budget.projects
					.filter((project) => project.alert)
					.map((project) => ({ name: project.name, alert: project.alert, budget: project.budget, spent: project.spent, progress: project.progress }))
			}
		};
	}
}
