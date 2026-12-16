// Empties every table of the test database except the ones migrations fill with reference data.
// The table list is read from Postgres, so a new model is covered without editing this file.
// Every test file that touches the database calls this in its first beforeAll: bun runs all files in one process
// on one database, and a file must not see the rows another file left behind (that made results depend on file order).
import { prisma } from '../src/shared/db';

// _prisma_migrations: migration history; Period: the school's periods 0-N, inserted by migrations, not by tests
const KEEP = ['_prisma_migrations', 'Period'];

export async function resetDatabase() {
	const tables = await prisma.$queryRawUnsafe<{ tablename: string }[]>(
		`SELECT tablename FROM pg_tables WHERE schemaname = current_schema() AND tablename <> ALL($1::text[])`,
		KEEP
	);
	if (tables.length === 0) {
		return;
	}
	const list = tables.map(({ tablename }) => `"${tablename.replaceAll('"', '""')}"`).join(', ');
	await prisma.$executeRawUnsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
}
