-- CreateTable
CREATE TABLE "LineGroup" (
    "groupId" TEXT NOT NULL,
    "name" TEXT,
    "classroomId" TEXT,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "boundAt" TIMESTAMP(3),

    CONSTRAINT "LineGroup_pkey" PRIMARY KEY ("groupId")
);

-- CreateIndex
CREATE INDEX "LineGroup_classroomId_idx" ON "LineGroup"("classroomId");

-- AddForeignKey
ALTER TABLE "LineGroup" ADD CONSTRAINT "LineGroup_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE SET NULL ON UPDATE CASCADE;
