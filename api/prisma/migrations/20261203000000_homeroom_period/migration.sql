-- Add Homeroom (period 0) before Period 1 if not already configured
INSERT INTO "Period" ("number", "start", "end") VALUES (0, '08:00', '08:30')
ON CONFLICT ("number") DO NOTHING;
