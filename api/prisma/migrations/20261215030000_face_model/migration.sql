-- Face check-in moved from face-api.js to SFace (OpenCV Zoo). Existing enrollments were made with face-api.js and
-- cannot be compared with SFace embeddings: keep them marked as such so the app can ask for a retake.
ALTER TABLE "FaceProfile" ADD COLUMN "model" TEXT NOT NULL DEFAULT 'face-api';
ALTER TABLE "FaceProfile" ALTER COLUMN "model" DROP DEFAULT;

ALTER TABLE "TeacherFaceProfile" ADD COLUMN "model" TEXT NOT NULL DEFAULT 'face-api';
ALTER TABLE "TeacherFaceProfile" ALTER COLUMN "model" DROP DEFAULT;
