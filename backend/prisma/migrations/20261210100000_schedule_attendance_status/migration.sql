BEGIN;

ALTER TABLE "employee_schedules" ALTER COLUMN "status" DROP DEFAULT;
ALTER TYPE "schedule_status" RENAME TO "schedule_status_old";
CREATE TYPE "schedule_status" AS ENUM (
  'SCHEDULED', 'FULL_HOURS', 'INSUFFICIENT_HOURS', 'NOT_WORKED', 'CANCELLED'
);

-- The old COMPLETED value did not distinguish full attendance, missing hours and absences.
ALTER TABLE "employee_schedules" ALTER COLUMN "status" TYPE "schedule_status"
  USING (CASE WHEN "status"::text = 'COMPLETED' THEN 'SCHEDULED' ELSE "status"::text END)::"schedule_status";
ALTER TABLE "employee_schedules" ALTER COLUMN "status" SET DEFAULT 'SCHEDULED';
DROP TYPE "schedule_status_old";

COMMIT;
