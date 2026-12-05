BEGIN;

CREATE TABLE "shift_templates" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "business_id" UUID NOT NULL,
  "branch_id" UUID,
  "warehouse_id" UUID,
  "name" VARCHAR(100) NOT NULL,
  "start_time" VARCHAR(5) NOT NULL,
  "end_time" VARCHAR(5) NOT NULL,
  CONSTRAINT "shift_templates_one_location" CHECK (num_nonnulls("branch_id", "warehouse_id") = 1),
  CONSTRAINT "shift_templates_valid_time" CHECK (
    "start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    AND "end_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    AND "start_time" <> "end_time"
  ),
  CONSTRAINT "shift_templates_business_id_fkey" FOREIGN KEY ("business_id")
    REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "shift_templates_business_id_branch_id_fkey" FOREIGN KEY ("business_id", "branch_id")
    REFERENCES "branches"("business_id", "id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "shift_templates_business_id_warehouse_id_fkey" FOREIGN KEY ("business_id", "warehouse_id")
    REFERENCES "warehouses"("business_id", "id") ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE UNIQUE INDEX "shift_templates_business_id_branch_id_name_key"
  ON "shift_templates"("business_id", "branch_id", "name");
CREATE UNIQUE INDEX "shift_templates_business_id_warehouse_id_name_key"
  ON "shift_templates"("business_id", "warehouse_id", "name");

COMMIT;
