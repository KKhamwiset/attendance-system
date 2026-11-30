import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

export const prisma = new PrismaClient({
	adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! })
});

/** 'YYYY-MM-DD' <-> Date for @db.Date columns (kept in UTC to avoid TZ shifts). */
export const toDate = (key: string) => new Date(`${key}T00:00:00.000Z`);
export const dateKey = (d: Date) => d.toISOString().slice(0, 10);
