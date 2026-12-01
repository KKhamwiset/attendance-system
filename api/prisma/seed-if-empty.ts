// Production start step: load the demo data only into a brand-new (empty) database.
import { prisma } from '../src/db';

const users = await prisma.user.count();
if (users === 0) await import('./seed');
else {
	console.log(`Seed skipped: database already has ${users} users`);
	await prisma.$disconnect();
}
