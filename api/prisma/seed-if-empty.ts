// Container start step (see Dockerfile): set up a brand-new (empty) database, then leave it alone forever after.
// - Production: creates only the first admin, from ADMIN_EMAIL / ADMIN_PASSWORD. No demo data, no known password.
// - Anything else (local Docker, staging): loads the demo data from seed.ts.
import { prisma } from '../src/shared/db';

const userCount = await prisma.user.count();
if (userCount > 0) {
	console.log(`Seed skipped: database already has ${userCount} users`);
	await prisma.$disconnect();
} else if (process.env.NODE_ENV === 'production') {
	const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
	const password = process.env.ADMIN_PASSWORD;
	if (!email || !password || password.length < 8) {
		console.error(
			'First start on an empty database: set ADMIN_EMAIL and ADMIN_PASSWORD (at least 8 characters) to create the first admin, then deploy again.'
		);
		await prisma.$disconnect();
		process.exit(1);
	}
	await prisma.user.create({ data: { email, passwordHash: await Bun.password.hash(password), role: 'ADMIN' } });
	console.log(`Created the first admin: ${email} — you can remove ADMIN_PASSWORD from the environment now.`);
	await prisma.$disconnect();
} else {
	await import('./seed');
}
