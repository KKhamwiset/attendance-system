-- CreateTable
CREATE TABLE "FaceProfile" (
    "studentId" TEXT NOT NULL,
    "descriptors" JSONB NOT NULL,
    "enrolledById" TEXT NOT NULL,
    "enrolledByName" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FaceProfile_pkey" PRIMARY KEY ("studentId")
);

-- CreateTable
CREATE TABLE "GateCheckIn" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "checkedInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "AttendanceStatus" NOT NULL,
    "distance" DOUBLE PRECISION NOT NULL,
    "recordedByRole" "Role" NOT NULL,
    "recordedById" TEXT NOT NULL,
    "recordedByName" TEXT NOT NULL,

    CONSTRAINT "GateCheckIn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GateCheckIn_classroomId_date_idx" ON "GateCheckIn"("classroomId", "date");

-- CreateIndex
CREATE INDEX "GateCheckIn_date_idx" ON "GateCheckIn"("date");

-- CreateIndex
CREATE UNIQUE INDEX "GateCheckIn_studentId_date_key" ON "GateCheckIn"("studentId", "date");

-- AddForeignKey
ALTER TABLE "FaceProfile" ADD CONSTRAINT "FaceProfile_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateCheckIn" ADD CONSTRAINT "GateCheckIn_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

