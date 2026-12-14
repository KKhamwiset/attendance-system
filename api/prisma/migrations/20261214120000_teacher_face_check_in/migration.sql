-- CreateTable
CREATE TABLE "TeacherFaceProfile" (
    "teacherId" TEXT NOT NULL,
    "descriptors" JSONB NOT NULL,
    "enrolledById" TEXT NOT NULL,
    "enrolledByName" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeacherFaceProfile_pkey" PRIMARY KEY ("teacherId")
);

-- CreateTable
CREATE TABLE "TeacherCheckIn" (
    "id" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "checkedInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "AttendanceStatus" NOT NULL,
    "distance" DOUBLE PRECISION NOT NULL,
    "recordedByRole" "Role" NOT NULL,
    "recordedById" TEXT NOT NULL,
    "recordedByName" TEXT NOT NULL,

    CONSTRAINT "TeacherCheckIn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TeacherCheckIn_date_idx" ON "TeacherCheckIn"("date");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherCheckIn_teacherId_date_key" ON "TeacherCheckIn"("teacherId", "date");

-- AddForeignKey
ALTER TABLE "TeacherFaceProfile" ADD CONSTRAINT "TeacherFaceProfile_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherCheckIn" ADD CONSTRAINT "TeacherCheckIn_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

