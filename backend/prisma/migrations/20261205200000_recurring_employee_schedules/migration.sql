ALTER TABLE "employee_schedules"
  ADD COLUMN "shift_name" VARCHAR(100),
  ADD COLUMN "series_id" UUID,
  ADD COLUMN "series_start" DATE,
  ADD COLUMN "series_end" DATE,
  ADD COLUMN "series_weekdays" SMALLINT[] NOT NULL DEFAULT '{}';

CREATE INDEX "employee_schedules_business_id_series_id_work_date_idx"
  ON "employee_schedules" ("business_id", "series_id", "work_date");
