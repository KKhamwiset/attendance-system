import { prisma, toDateKey, toDbDate } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { requireAdmin, type AuthUser } from '../../shared/auth';
import { writeAuditLog } from '../../shared/audit';

export const DEPARTMENT_LABELS = {
	ACADEMIC: 'ฝ่ายบริหารวิชาการ',
	PERSONNEL: 'ฝ่ายบริหารงานบุคคล',
	BUDGET: 'ฝ่ายบริหารงบประมาณและแผนงาน',
	GENERAL: 'ฝ่ายบริหารทั่วไป'
} as const;
type Department = keyof typeof DEPARTMENT_LABELS;

/** Thai government fiscal year (Buddhist era): October starts the next one. Dec 2026 is ปีงบประมาณ 2570. */
export function currentFiscalYear(now = new Date()) {
	const [year, month] = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }).split('-').map(Number) as [number, number];
	return (month >= 10 ? year + 1 : year) + 543;
}

const baht = (value: unknown) => Math.round(Number(value) * 100) / 100;
const formatBaht = (value: number) => value.toLocaleString('th-TH', { maximumFractionDigits: 2 });

export abstract class BudgetService {
	static async list(user: AuthUser | null, fiscalYear = currentFiscalYear()) {
		requireAdmin(user);
		const projects = await prisma.budgetProject.findMany({ where: { fiscalYear }, orderBy: { createdAt: 'asc' } });
		const sums = await prisma.budgetExpense.groupBy({
			by: ['projectId'],
			where: { projectId: { in: projects.map((project) => project.id) } },
			_sum: { amount: true },
			_count: { _all: true }
		});
		const sumOf = new Map(sums.map((row) => [row.projectId, { spent: baht(row._sum.amount ?? 0), count: row._count._all }]));
		const rows = projects.map((project) => {
			const budget = baht(project.budget);
			const spent = sumOf.get(project.id)?.spent ?? 0;
			return {
				id: project.id,
				fiscalYear: project.fiscalYear,
				name: project.name,
				department: project.department as Department,
				ownerName: project.ownerName,
				budget,
				spent,
				remaining: baht(budget - spent),
				expenseCount: sumOf.get(project.id)?.count ?? 0,
				progress: project.progress,
				note: project.note,
				/** Over budget, or money going out much faster than the work (spent share > progress + 15 points). */
				alert: spent > budget ? 'over' : budget > 0 && (spent / budget) * 100 > project.progress + 15 ? 'ahead' : null
			};
		});
		const totalBudget = baht(rows.reduce((sum, row) => sum + row.budget, 0));
		const totalSpent = baht(rows.reduce((sum, row) => sum + row.spent, 0));
		return { fiscalYear, totalBudget, totalSpent, totalRemaining: baht(totalBudget - totalSpent), projects: rows };
	}

	static async saveProject(
		user: AuthUser | null,
		id: string | null,
		body: { fiscalYear: number; name: string; department: Department; ownerName?: string | null; budget: number; progress?: number; note?: string | null }
	) {
		const actor = requireAdmin(user);
		const name = body.name.trim();
		if (!name) {
			throw new HttpError(400, 'กรุณาใส่ชื่อโครงการ');
		}
		const data = {
			fiscalYear: body.fiscalYear,
			name,
			department: body.department,
			ownerName: body.ownerName?.trim() || null,
			budget: baht(body.budget),
			progress: body.progress ?? 0,
			note: body.note?.trim() || null
		};
		const saved = await prisma.$transaction(async (transaction) => {
			const row = id
				? await transaction.budgetProject.update({ where: { id }, data })
				: await transaction.budgetProject.create({ data });
			await writeAuditLog(
				actor,
				{
					action: 'budget.project_save',
					summary: `${id ? 'แก้ไข' : 'เพิ่ม'}โครงการ "${name}" ปีงบประมาณ ${body.fiscalYear} งบ ${formatBaht(data.budget)} บาท`,
					details: { projectId: row.id }
				},
				transaction
			);
			return row;
		});
		return { id: saved.id };
	}

	static async removeProject(user: AuthUser | null, id: string) {
		const actor = requireAdmin(user);
		const project = await prisma.budgetProject.findUnique({ where: { id } });
		if (!project) {
			throw new HttpError(404, 'ไม่พบโครงการ');
		}
		await prisma.$transaction(async (transaction) => {
			await transaction.budgetProject.delete({ where: { id } });
			await writeAuditLog(
				actor,
				{ action: 'budget.project_delete', summary: `ลบโครงการ "${project.name}" ปีงบประมาณ ${project.fiscalYear}`, details: { projectId: id } },
				transaction
			);
		});
		return { ok: true };
	}

	static async expenses(user: AuthUser | null, projectId: string) {
		requireAdmin(user);
		const rows = await prisma.budgetExpense.findMany({ where: { projectId }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] });
		return rows.map((row) => ({
			id: row.id,
			date: toDateKey(row.date),
			description: row.description,
			vendor: row.vendor,
			amount: baht(row.amount),
			recordedByName: row.recordedByName
		}));
	}

	static async addExpense(user: AuthUser | null, projectId: string, body: { date: string; description: string; vendor?: string | null; amount: number }) {
		const actor = requireAdmin(user);
		const project = await prisma.budgetProject.findUnique({ where: { id: projectId } });
		if (!project) {
			throw new HttpError(404, 'ไม่พบโครงการ');
		}
		const description = body.description.trim();
		const amount = baht(body.amount);
		const row = await prisma.$transaction(async (transaction) => {
			const created = await transaction.budgetExpense.create({
				data: { projectId, date: toDbDate(body.date), description, vendor: body.vendor?.trim() || null, amount, recordedByName: actor.name }
			});
			await writeAuditLog(
				actor,
				{
					action: 'budget.expense_create',
					summary: `บันทึกเบิกจ่าย ${formatBaht(amount)} บาท (${description}) โครงการ "${project.name}"`,
					details: { projectId, expenseId: created.id }
				},
				transaction
			);
			return created;
		});
		return { id: row.id };
	}

	static async removeExpense(user: AuthUser | null, id: string) {
		const actor = requireAdmin(user);
		const expense = await prisma.budgetExpense.findUnique({ where: { id }, include: { project: { select: { name: true } } } });
		if (!expense) {
			throw new HttpError(404, 'ไม่พบรายการเบิกจ่าย');
		}
		await prisma.$transaction(async (transaction) => {
			await transaction.budgetExpense.delete({ where: { id } });
			await writeAuditLog(
				actor,
				{
					action: 'budget.expense_delete',
					summary: `ลบรายการเบิกจ่าย ${formatBaht(baht(expense.amount))} บาท (${expense.description}) โครงการ "${expense.project.name}"`,
					details: { expenseId: id }
				},
				transaction
			);
		});
		return { ok: true };
	}
}
