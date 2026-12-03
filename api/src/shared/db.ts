import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { HttpError } from './errors';

export const prisma = new PrismaClient({
	adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
	// ~400 KB per room: loaded only where a query selects it, never by a plain findMany/include
	omit: { classroom: { timetable: true } }
});

/** 'YYYY-MM-DD' <-> Date for @db.Date columns (kept in UTC to avoid time-zone shifts). */
export const toDateKey = (date: Date) => date.toISOString().slice(0, 10);

/** 'YYYY-MM-DD' -> Date; a date that doesn't exist on the calendar (2026-02-31, 2026-13-01) is a readable 400. */
export function toDbDate(dateKey: string) {
	const date = new Date(`${dateKey}T00:00:00.000Z`);
	if (Number.isNaN(date.getTime()) || toDateKey(date) !== dateKey) {
		throw new HttpError(400, `วันที่ไม่ถูกต้อง: ${dateKey}`);
	}
	return date;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Both ends of a from–to range, checked: valid dates, from ≤ to, and at most `maxDays` long. */
export function toDbDateRange(fromKey: string, toKey: string, maxDays = 366) {
	const from = toDbDate(fromKey);
	const to = toDbDate(toKey);
	if (from > to) {
		throw new HttpError(400, 'วันที่เริ่มต้องไม่หลังวันที่สิ้นสุด');
	}
	if ((to.getTime() - from.getTime()) / DAY_MS + 1 > maxDays) {
		throw new HttpError(400, `เลือกช่วงวันที่ได้ไม่เกิน ${maxDays} วัน`);
	}
	return { from, to };
}
