BEGIN;

ALTER TABLE "employee_schedules"
  DROP COLUMN "weekly_plan_id";

DROP TABLE "staff_weekly_plans";

DELETE FROM "staff_work_requests"
WHERE "kind" <> 'AVAILABILITY' OR "status" NOT IN ('PENDING', 'APPROVED');

ALTER TABLE "staff_work_requests" RENAME TO "staff_availabilities";

ALTER TABLE "staff_availabilities"
  DROP COLUMN "kind",
  DROP COLUMN "status",
  DROP COLUMN "reason",
  DROP COLUMN "review_note",
  DROP COLUMN "schedule_id",
  DROP COLUMN "other_schedule_id",
  DROP COLUMN "other_user_id",
  DROP COLUMN "replacement_user_id",
  DROP COLUMN "reviewed_at",
  DROP COLUMN "reviewed_by_id";

ALTER TABLE "staff_availabilities" RENAME CONSTRAINT "staff_work_requests_pkey" TO "staff_availabilities_pkey";
ALTER TABLE "staff_availabilities" RENAME CONSTRAINT "staff_work_requests_business_id_fkey" TO "staff_availabilities_business_id_fkey";
ALTER TABLE "staff_availabilities" RENAME CONSTRAINT "staff_work_requests_business_id_branch_id_fkey" TO "staff_availabilities_business_id_branch_id_fkey";
ALTER TABLE "staff_availabilities" RENAME CONSTRAINT "staff_work_requests_business_id_warehouse_id_fkey" TO "staff_availabilities_business_id_warehouse_id_fkey";
ALTER TABLE "staff_availabilities" RENAME CONSTRAINT "staff_work_requests_business_id_user_id_fkey" TO "staff_availabilities_business_id_user_id_fkey";
ALTER TABLE "staff_availabilities" RENAME CONSTRAINT "staff_work_requests_one_location" TO "staff_availabilities_one_location";
ALTER TABLE "staff_availabilities" RENAME CONSTRAINT "staff_work_requests_valid_time" TO "staff_availabilities_valid_time";

ALTER INDEX "staff_work_requests_business_id_user_id_work_date_idx" RENAME TO "staff_availabilities_business_id_user_id_work_date_idx";
ALTER INDEX "staff_work_requests_business_id_branch_id_work_date_idx" RENAME TO "staff_availabilities_business_id_branch_id_work_date_idx";
ALTER INDEX "staff_work_requests_business_id_warehouse_id_work_date_idx" RENAME TO "staff_availabilities_business_id_warehouse_id_work_date_idx";

-- Keep pending registrations from the legacy branch-only flow as availability.
-- Approved legacy registrations already have an official employee schedule.
INSERT INTO "staff_availabilities"
  ("business_id", "user_id", "branch_id", "work_date", "starts_at", "ends_at", "created_at")
SELECT r."business_id", r."user_id", r."branch_id", r."work_date", r."starts_at", r."ends_at", r."created_at"
FROM "staff_schedule_requests" AS r
WHERE r."status" = 'PENDING' AND r."ends_at" > r."starts_at"
  AND NOT EXISTS (
    SELECT 1
    FROM "staff_availabilities" AS a
    WHERE a."business_id" = r."business_id" AND a."user_id" = r."user_id"
      AND a."branch_id" = r."branch_id"
      AND a."starts_at" < r."ends_at" AND a."ends_at" > r."starts_at"
  );

DROP TABLE "staff_schedule_requests";
DROP TYPE "staff_schedule_request_status";

COMMIT;
