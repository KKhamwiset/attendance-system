-- Optional photo attached to an attendance session, stored in Cloudflare R2 (photoKey)
ALTER TABLE "AttendanceSession" ADD COLUMN "photoKey" TEXT;
ALTER TABLE "AttendanceSession" ADD COLUMN "photoMimeType" TEXT;
