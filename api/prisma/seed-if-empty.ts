// Production start step: load the demo data only into a brand-new (empty) database.
import { prisma } from '../src/shared/db';

const userCount = await prisma.user.count();
if (userCount === 0) await import('./seed');
else {
	console.log(`Seed skipped: database already has ${userCount} users`);
	await prisma.$disconnect();
}
