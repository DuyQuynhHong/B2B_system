BEGIN;

CREATE TYPE "staff_schedule_request_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN');

CREATE TABLE "staff_attendance" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "business_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "work_date" DATE NOT NULL,
  "checked_in_at" TIMESTAMPTZ(6) NOT NULL,
  "checked_out_at" TIMESTAMPTZ(6),
  CONSTRAINT "staff_attendance_business_id_fkey"
    FOREIGN KEY ("business_id") REFERENCES "businesses" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "staff_attendance_business_id_user_id_fkey"
    FOREIGN KEY ("business_id", "user_id") REFERENCES "users" ("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "staff_attendance_valid_time" CHECK ("checked_out_at" >= "checked_in_at")
);

CREATE UNIQUE INDEX "staff_attendance_business_id_user_id_work_date_key"
  ON "staff_attendance" ("business_id", "user_id", "work_date");

CREATE TABLE "staff_schedule_requests" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "business_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "work_date" DATE NOT NULL,
  "starts_at" TIMESTAMPTZ(6) NOT NULL,
  "ends_at" TIMESTAMPTZ(6) NOT NULL,
  "note" VARCHAR(500),
  "status" "staff_schedule_request_status" NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_at" TIMESTAMPTZ(6),
  "reviewed_by_id" UUID,
  CONSTRAINT "staff_schedule_requests_business_id_fkey"
    FOREIGN KEY ("business_id") REFERENCES "businesses" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "staff_schedule_requests_business_id_user_id_fkey"
    FOREIGN KEY ("business_id", "user_id") REFERENCES "users" ("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "staff_schedule_requests_business_id_branch_id_fkey"
    FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches" ("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "staff_schedule_requests_business_id_reviewed_by_id_fkey"
    FOREIGN KEY ("business_id", "reviewed_by_id") REFERENCES "users" ("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "staff_schedule_requests_valid_time" CHECK ("ends_at" > "starts_at"),
  CONSTRAINT "staff_schedule_requests_review_consistency" CHECK (
    ("status" IN ('APPROVED', 'REJECTED') AND "reviewed_at" IS NOT NULL AND "reviewed_by_id" IS NOT NULL)
    OR ("status" IN ('PENDING', 'WITHDRAWN') AND "reviewed_at" IS NULL AND "reviewed_by_id" IS NULL)
  )
);

CREATE INDEX "staff_schedule_requests_business_id_user_id_status_idx"
  ON "staff_schedule_requests" ("business_id", "user_id", "status");
CREATE INDEX "staff_schedule_requests_business_id_branch_id_status_idx"
  ON "staff_schedule_requests" ("business_id", "branch_id", "status");
CREATE INDEX "staff_schedule_requests_business_id_reviewed_by_id_idx"
  ON "staff_schedule_requests" ("business_id", "reviewed_by_id");

COMMIT;
