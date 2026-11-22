ALTER TABLE "users"
ADD COLUMN "warehouse_id" UUID,
ADD COLUMN "first_name" VARCHAR(100),
ADD COLUMN "last_name" VARCHAR(100),
ADD COLUMN "hire_date" DATE,
ADD COLUMN "dob" DATE,
ADD COLUMN "address" TEXT,
ADD COLUMN "gender" VARCHAR(10);

UPDATE "users"
SET
  "first_name" = "full_name",
  "last_name" = '',
  "hire_date" = "created_at"::date
WHERE "first_name" IS NULL;

ALTER TABLE "users"
ADD CONSTRAINT "users_gender_check"
CHECK ("gender" IS NULL OR "gender" IN ('MALE', 'FEMALE', 'OTHER'));

CREATE INDEX "users_business_id_warehouse_id_fkey_idx"
ON "users"("business_id", "warehouse_id");

ALTER TABLE "users"
ADD CONSTRAINT "users_business_id_warehouse_id_fkey"
FOREIGN KEY ("business_id", "warehouse_id")
REFERENCES "warehouses"("business_id", "id")
ON DELETE NO ACTION
ON UPDATE NO ACTION;
