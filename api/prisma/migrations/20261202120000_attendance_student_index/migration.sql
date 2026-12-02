-- CreateIndex: per-student reports and student deletes filter Attendance by studentId alone
CREATE INDEX "Attendance_studentId_idx" ON "Attendance"("studentId");
