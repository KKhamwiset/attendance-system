-- AlterTable
ALTER TABLE "Teacher" ADD COLUMN     "avatar" BYTEA,
ADD COLUMN     "avatarMimeType" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "avatar" BYTEA,
ADD COLUMN     "avatarMimeType" TEXT,
ADD COLUMN     "name" TEXT NOT NULL DEFAULT 'ผู้ดูแลระบบ';
