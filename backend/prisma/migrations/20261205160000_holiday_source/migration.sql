DO $$
BEGIN
  CREATE TYPE "holiday_source" AS ENUM ('MANUAL', 'GOOGLE_CALENDAR');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "holidays"
  ADD COLUMN IF NOT EXISTS "source" "holiday_source" NOT NULL DEFAULT 'MANUAL';
