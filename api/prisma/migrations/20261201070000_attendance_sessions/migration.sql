-- Attendance moves from "per timetable slot" to "per classroom + date + period" sessions.
-- Existing records are kept: each (classroom, date, period) becomes one session whose
-- subjectCode is the old slot's subject and recordedBy is the slot's teacher.

-- CreateTable
CREATE TABLE "AttendanceSession" (
    "id" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "period" INTEGER NOT NULL,
    "subjectCode" TEXT NOT NULL,
    "recordedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendanceSession_pkey" PRIMARY KEY ("id")
);

-- Backfill sessions from existing attendance
INSERT INTO "AttendanceSession" ("id", "classroomId", "date", "period", "subjectCode", "recordedById", "updatedAt")
SELECT gen_random_uuid()::text, s."classroomId", a."date", s."period", MIN(s."subject"), MIN(t."userId"), MAX(a."updatedAt")
FROM "Attendance" a
JOIN "ScheduleSlot" s ON s."id" = a."slotId"
LEFT JOIN "Teacher" t ON t."id" = s."teacherId"
GROUP BY s."classroomId", a."date", s."period";

-- Point each record at its session
ALTER TABLE "Attendance" ADD COLUMN "sessionId" TEXT;
UPDATE "Attendance" a
SET "sessionId" = se."id"
FROM "ScheduleSlot" s, "AttendanceSession" se
WHERE s."id" = a."slotId" AND se."classroomId" = s."classroomId" AND se."date" = a."date" AND se."period" = s."period";
ALTER TABLE "Attendance" ALTER COLUMN "sessionId" SET NOT NULL;

-- Drop the old slot-based columns
ALTER TABLE "Attendance" DROP CONSTRAINT "Attendance_slotId_fkey";
DROP INDEX "Attendance_date_idx";
DROP INDEX "Attendance_slotId_studentId_date_key";
ALTER TABLE "Attendance" DROP COLUMN "date",
DROP COLUMN "slotId",
DROP COLUMN "updatedAt";

-- CreateIndex
CREATE INDEX "AttendanceSession_date_idx" ON "AttendanceSession"("date");
CREATE UNIQUE INDEX "AttendanceSession_classroomId_date_period_key" ON "AttendanceSession"("classroomId", "date", "period");
CREATE UNIQUE INDEX "Attendance_sessionId_studentId_key" ON "Attendance"("sessionId", "studentId");

-- AddForeignKey
ALTER TABLE "AttendanceSession" ADD CONSTRAINT "AttendanceSession_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AttendanceSession" ADD CONSTRAINT "AttendanceSession_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AttendanceSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
