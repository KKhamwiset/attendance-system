// Preloaded by `bun test` (see bunfig.toml) before any test file imports the app.
// Tests run against their own database — DATABASE_URL's database name + "_test", or TEST_DATABASE_URL —
// so they never touch development data. Migrations are applied, then every table is emptied.
import { afterAll, beforeAll } from 'bun:test';

const baseUrl = process.env.DATABASE_URL;
if (!baseUrl && !process.env.TEST_DATABASE_URL) {
	throw new Error('Set DATABASE_URL (api/.env) or TEST_DATABASE_URL to run the tests');
}
const testUrl = process.env.TEST_DATABASE_URL ?? (() => {
	const url = new URL(baseUrl!);
	url.pathname = `${url.pathname.replace(/^\//, '')}_test`;
	return url.toString();
})();
process.env.DATABASE_URL = testUrl;
process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret';
// Historical fixture dates (e.g. 2026-11-30) stay valid regardless of when tests run; backdate tests set this explicitly.
process.env.MAX_BACKDATE_DAYS = '0';
// Keep automated tests off the real Cloudflare R2 bucket (use the local fallback instead).
delete process.env.R2_ACCOUNT_ID;
delete process.env.R2_ENDPOINT;
delete process.env.R2_ACCESS_KEY_ID;
delete process.env.R2_SECRET_ACCESS_KEY;
delete process.env.R2_BUCKET;

const migrate = Bun.spawnSync(['bunx', 'prisma', 'migrate', 'deploy'], {
	cwd: `${import.meta.dir}/..`,
	env: { ...process.env, DATABASE_URL: testUrl },
	stdout: 'pipe',
	stderr: 'pipe'
});
if (migrate.exitCode !== 0) {
	throw new Error(`prisma migrate deploy failed for the test database:\n${migrate.stderr.toString()}`);
}

const { prisma } = await import('../src/shared/db');

export async function resetDatabase() {
	await prisma.$executeRawUnsafe(
		'TRUNCATE "BudgetExpense", "BudgetProject", "Substitution", "StaffLeave", "TeacherCheckIn", "TeacherFaceProfile", "GateCheckIn", "FaceProfile", "AuditLog", "Attendance", "AttendanceSession", "ScheduleSlot", "LeaveRequest", "BehaviorRecord", "Student", "Classroom", "Teacher", "User", "Subject", "School", "AcademicTerm", "SchoolHoliday" CASCADE'
	);
}

beforeAll(resetDatabase);
afterAll(() => prisma.$disconnect());
