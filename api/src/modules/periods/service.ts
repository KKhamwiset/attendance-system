import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import { formatPeriodLabel } from '../../shared/format';
import type { UpsertPeriodInput } from './model';

export abstract class PeriodService {
	/** Period number from the URL: 0 (Homeroom) or a whole number 1–20. */
	static parsePeriodNumber(value: string) {
		const number = Number(value);
		if (!Number.isInteger(number) || number < 0 || number > 20) {
			throw new HttpError(400, 'เลขคาบต้องเป็น 0 (โฮมรูม) หรือ 1–20');
		}
		return number;
	}

	/** Each period must start before it ends, and no two periods may overlap. */
	static assertValidPeriods(periods: { number: number; start: string; end: string }[]) {
		const sorted = [...periods].sort((first, second) => first.start.localeCompare(second.start));
		for (const period of sorted) {
			if (period.start >= period.end) {
				throw new HttpError(400, `${formatPeriodLabel(period.number)}: เวลาเริ่มต้องก่อนเวลาสิ้นสุด`);
			}
		}
		for (let index = 1; index < sorted.length; index++) {
			if (sorted[index]!.start < sorted[index - 1]!.end) {
				throw new HttpError(400, `${formatPeriodLabel(sorted[index]!.number)} เวลาทับกับ${formatPeriodLabel(sorted[index - 1]!.number)}`);
			}
		}
	}

	static list() {
		return prisma.period.findMany({ orderBy: { number: 'asc' } });
	}

	static async upsert(actor: AuditActor, rawNumber: string, data: UpsertPeriodInput) {
		const number = PeriodService.parsePeriodNumber(rawNumber);
		const periods = await prisma.period.findMany();
		const before = periods.find((period) => period.number === number);
		PeriodService.assertValidPeriods([...periods.filter((period) => period.number !== number), { number, start: data.start, end: data.end }]);
		return prisma.$transaction(async (transaction) => {
			const period = await transaction.period.upsert({ where: { number }, create: { number, ...data }, update: data });
			const label = formatPeriodLabel(number);
			const summary = before
				? `แก้เวลา${label}: ${before.start}–${before.end} → ${period.start}–${period.end}`
				: `เพิ่ม${label} เวลา ${period.start}–${period.end}`;
			if (!before || before.start !== period.start || before.end !== period.end) {
				await writeAuditLog(actor, { action: 'period.save', summary }, transaction);
			}
			return period;
		});
	}

	static async remove(actor: AuditActor, rawNumber: string) {
		const number = PeriodService.parsePeriodNumber(rawNumber);
		await prisma.$transaction(async (transaction) => {
			const period = await transaction.period.delete({ where: { number } });
			await writeAuditLog(
				actor,
				{ action: 'period.delete', summary: `ลบ${formatPeriodLabel(number)} (${period.start}–${period.end})` },
				transaction
			);
		});
		return { ok: true };
	}
}
