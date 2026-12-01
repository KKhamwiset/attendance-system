-- CreateTable
CREATE TABLE "School" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "logo" BYTEA,
    "logoMimeType" TEXT,

    CONSTRAINT "School_pkey" PRIMARY KEY ("id")
);
