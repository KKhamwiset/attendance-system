-- CreateEnum
CREATE TYPE "Department" AS ENUM ('ACADEMIC', 'PERSONNEL', 'BUDGET', 'GENERAL');

-- CreateTable
CREATE TABLE "TeacherDepartment" (
    "teacherId" TEXT NOT NULL,
    "department" "Department" NOT NULL,
    "isHead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeacherDepartment_pkey" PRIMARY KEY ("teacherId","department")
);

-- CreateIndex
CREATE INDEX "TeacherDepartment_department_idx" ON "TeacherDepartment"("department");

-- AddForeignKey
ALTER TABLE "TeacherDepartment" ADD CONSTRAINT "TeacherDepartment_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

