-- Teachers sign in with name + PIN instead of an email/password User account.
-- AttendanceSession.recordedBy now points at Teacher (was User); existing values are converted.
-- Teachers start without a PIN: an admin sets one ("reset PIN") before they can sign in.

-- DropForeignKey
ALTER TABLE "AttendanceSession" DROP CONSTRAINT "AttendanceSession_recordedById_fkey";

-- Convert recordedById: User.id -> Teacher.id (sessions saved by an admin account become NULL)
UPDATE "AttendanceSession" s SET "recordedById" = t."id" FROM "Teacher" t WHERE t."userId" = s."recordedById";
UPDATE "AttendanceSession" SET "recordedById" = NULL WHERE "recordedById" NOT IN (SELECT "id" FROM "Teacher");

-- Detach teachers from User accounts
ALTER TABLE "Teacher" DROP CONSTRAINT "Teacher_userId_fkey";
DROP INDEX "Teacher_userId_key";
ALTER TABLE "Teacher" DROP COLUMN "userId",
ADD COLUMN     "pinFailedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pinHash" TEXT,
ADD COLUMN     "pinLockedUntil" TIMESTAMP(3),
ADD COLUMN     "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- Teacher login accounts are no longer used
DELETE FROM "User" WHERE "role" = 'TEACHER';

-- AddForeignKey
ALTER TABLE "AttendanceSession" ADD CONSTRAINT "AttendanceSession_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "Teacher"("id") ON DELETE SET NULL ON UPDATE CASCADE;
