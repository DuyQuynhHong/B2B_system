-- AlterTable
ALTER TABLE "employee_schedules" ADD COLUMN     "warehouse_id" UUID,
ADD COLUMN     "weekly_plan_id" UUID,
ALTER COLUMN "branch_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "staff_attendance" ADD COLUMN     "branch_id" UUID,
ADD COLUMN     "warehouse_id" UUID;

-- CreateTable
CREATE TABLE "staff_weekly_plans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "business_id" UUID NOT NULL,
    "branch_id" UUID,
    "warehouse_id" UUID,
    "week" DATE NOT NULL,
    "assignments" JSONB NOT NULL,
    "coverage" JSONB NOT NULL,
    "targets" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "published_at" TIMESTAMPTZ(6),

    CONSTRAINT "staff_weekly_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_work_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "business_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "branch_id" UUID,
    "warehouse_id" UUID,
    "kind" VARCHAR(16) NOT NULL,
    "status" "staff_schedule_request_status" NOT NULL DEFAULT 'PENDING',
    "work_date" DATE NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "reason" VARCHAR(500),
    "review_note" VARCHAR(500),
    "schedule_id" UUID,
    "other_schedule_id" UUID,
    "other_user_id" UUID,
    "replacement_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMPTZ(6),
    "reviewed_by_id" UUID,

    CONSTRAINT "staff_work_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_weekly_plans_business_id_id_key" ON "staff_weekly_plans"("business_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_weekly_plans_business_id_branch_id_week_key" ON "staff_weekly_plans"("business_id", "branch_id", "week");

-- CreateIndex
CREATE UNIQUE INDEX "staff_weekly_plans_business_id_warehouse_id_week_key" ON "staff_weekly_plans"("business_id", "warehouse_id", "week");

-- CreateIndex
CREATE INDEX "staff_work_requests_business_id_user_id_work_date_idx" ON "staff_work_requests"("business_id", "user_id", "work_date");

-- CreateIndex
CREATE INDEX "staff_work_requests_business_id_branch_id_work_date_idx" ON "staff_work_requests"("business_id", "branch_id", "work_date");

-- CreateIndex
CREATE INDEX "staff_work_requests_business_id_warehouse_id_work_date_idx" ON "staff_work_requests"("business_id", "warehouse_id", "work_date");

-- CreateIndex
CREATE INDEX "employee_schedules_business_id_warehouse_id_work_date_idx" ON "employee_schedules"("business_id", "warehouse_id", "work_date");

-- CreateIndex
CREATE INDEX "employee_schedules_business_id_weekly_plan_id_idx" ON "employee_schedules"("business_id", "weekly_plan_id");

-- CreateIndex
CREATE INDEX "staff_attendance_business_id_branch_id_work_date_idx" ON "staff_attendance"("business_id", "branch_id", "work_date");

-- CreateIndex
CREATE INDEX "staff_attendance_business_id_warehouse_id_work_date_idx" ON "staff_attendance"("business_id", "warehouse_id", "work_date");

-- AddForeignKey
ALTER TABLE "employee_schedules" ADD CONSTRAINT "employee_schedules_business_id_warehouse_id_fkey" FOREIGN KEY ("business_id", "warehouse_id") REFERENCES "warehouses"("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "employee_schedules" ADD CONSTRAINT "employee_schedules_business_id_weekly_plan_id_fkey" FOREIGN KEY ("business_id", "weekly_plan_id") REFERENCES "staff_weekly_plans"("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "staff_attendance" ADD CONSTRAINT "staff_attendance_business_id_branch_id_fkey" FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches"("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "staff_attendance" ADD CONSTRAINT "staff_attendance_business_id_warehouse_id_fkey" FOREIGN KEY ("business_id", "warehouse_id") REFERENCES "warehouses"("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "staff_weekly_plans" ADD CONSTRAINT "staff_weekly_plans_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "staff_weekly_plans" ADD CONSTRAINT "staff_weekly_plans_business_id_branch_id_fkey" FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches"("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "staff_weekly_plans" ADD CONSTRAINT "staff_weekly_plans_business_id_warehouse_id_fkey" FOREIGN KEY ("business_id", "warehouse_id") REFERENCES "warehouses"("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "staff_work_requests" ADD CONSTRAINT "staff_work_requests_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "staff_work_requests" ADD CONSTRAINT "staff_work_requests_business_id_branch_id_fkey" FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches"("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "staff_work_requests" ADD CONSTRAINT "staff_work_requests_business_id_warehouse_id_fkey" FOREIGN KEY ("business_id", "warehouse_id") REFERENCES "warehouses"("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "staff_work_requests" ADD CONSTRAINT "staff_work_requests_business_id_user_id_fkey" FOREIGN KEY ("business_id", "user_id") REFERENCES "users"("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "staff_work_requests" ADD CONSTRAINT "staff_work_requests_business_id_reviewed_by_id_fkey" FOREIGN KEY ("business_id", "reviewed_by_id") REFERENCES "users"("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "employee_schedules"
  ADD CONSTRAINT "employee_schedules_one_location" CHECK (num_nonnulls("branch_id", "warehouse_id") = 1);

ALTER TABLE "staff_attendance"
  ADD CONSTRAINT "staff_attendance_at_most_one_location" CHECK (num_nonnulls("branch_id", "warehouse_id") <= 1);

ALTER TABLE "staff_weekly_plans"
  ADD CONSTRAINT "staff_weekly_plans_one_location" CHECK (num_nonnulls("branch_id", "warehouse_id") = 1),
  ADD CONSTRAINT "staff_weekly_plans_monday" CHECK (EXTRACT(ISODOW FROM "week") = 1);

ALTER TABLE "staff_work_requests"
  ADD CONSTRAINT "staff_work_requests_one_location" CHECK (num_nonnulls("branch_id", "warehouse_id") = 1),
  ADD CONSTRAINT "staff_work_requests_valid_time" CHECK ("ends_at" > "starts_at"),
  ADD CONSTRAINT "staff_work_requests_valid_kind" CHECK ("kind" IN ('AVAILABILITY', 'LEAVE', 'LATE', 'SWAP'));

-- Recover a historical attendance location only when the day's schedule identifies it.
WITH scheduled_location AS (
  SELECT "business_id", "user_id", "work_date", MIN("branch_id"::text)::uuid AS branch_id
  FROM "employee_schedules"
  WHERE "status" <> 'CANCELLED' AND "branch_id" IS NOT NULL
  GROUP BY "business_id", "user_id", "work_date"
  HAVING COUNT(DISTINCT "branch_id") = 1
)
UPDATE "staff_attendance" AS attendance
SET "branch_id" = schedule.branch_id
FROM scheduled_location AS schedule
WHERE attendance."business_id" = schedule."business_id"
  AND attendance."user_id" = schedule."user_id"
  AND attendance."work_date" = schedule."work_date";
