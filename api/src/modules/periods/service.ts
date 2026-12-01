import { prisma } from '../../shared/db';
import { HttpError } from '../../shared/auth';
import type { UpsertPeriodInput } from './model';

export abstract class PeriodService {
	/** Period number from the URL: a whole number 1–20. */
	static parsePeriodNumber(value: string) {
		const number = Number(value);
		if (!Number.isInteger(number) || number < 1 || number > 20) throw new HttpError(400, 'เลขคาบต้องเป็น 1–20');
		return number;
	}

	/** Each period must start before it ends, and no two periods may overlap. */
	static assertValidPeriods(periods: { number: number; start: string; end: string }[]) {
		const sorted = [...periods].sort((first, second) => first.start.localeCompare(second.start));
		for (const period of sorted)
			if (period.start >= period.end) throw new HttpError(400, `คาบ ${period.number}: เวลาเริ่มต้องก่อนเวลาสิ้นสุด`);
		for (let index = 1; index < sorted.length; index++)
			if (sorted[index]!.start < sorted[index - 1]!.end)
				throw new HttpError(400, `คาบ ${sorted[index]!.number} เวลาทับกับคาบ ${sorted[index - 1]!.number}`);
	}

	static list() {
		return prisma.period.findMany({ orderBy: { number: 'asc' } });
	}

	static async upsert(rawNumber: string, data: UpsertPeriodInput) {
		const number = PeriodService.parsePeriodNumber(rawNumber);
		const others = (await prisma.period.findMany()).filter((period) => period.number !== number);
		PeriodService.assertValidPeriods([...others, { number, start: data.start, end: data.end }]);
		return prisma.period.upsert({ where: { number }, create: { number, ...data }, update: data });
	}

	static async remove(rawNumber: string) {
		await prisma.period.delete({ where: { number: PeriodService.parsePeriodNumber(rawNumber) } });
		return { ok: true };
	}
}
