import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

export const prisma = new PrismaClient({
	adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! })
});

/** 'YYYY-MM-DD' <-> Date for @db.Date columns (kept in UTC to avoid time-zone shifts). */
export const toDbDate = (dateKey: string) => new Date(`${dateKey}T00:00:00.000Z`);
export const toDateKey = (date: Date) => date.toISOString().slice(0, 10);
