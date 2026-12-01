-- CreateTable
CREATE TABLE "Period" (
    "number" INTEGER NOT NULL,
    "start" TEXT NOT NULL,
    "end" TEXT NOT NULL,

    CONSTRAINT "Period_pkey" PRIMARY KEY ("number")
);

-- Start with the school's current 7 periods
INSERT INTO "Period" ("number", "start", "end") VALUES
  (1, '08:30', '09:20'), (2, '09:20', '10:10'), (3, '10:20', '11:10'), (4, '11:10', '12:00'),
  (5, '13:00', '13:50'), (6, '13:50', '14:40'), (7, '14:40', '15:30');
