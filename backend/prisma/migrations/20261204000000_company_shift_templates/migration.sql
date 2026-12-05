BEGIN;

ALTER TABLE "shift_templates"
  DROP CONSTRAINT "shift_templates_one_location",
  ADD CONSTRAINT "shift_templates_at_most_one_location"
    CHECK (num_nonnulls("branch_id", "warehouse_id") <= 1);

CREATE UNIQUE INDEX "shift_templates_company_name_key"
  ON "shift_templates" ("business_id", lower("name"))
  WHERE "branch_id" IS NULL AND "warehouse_id" IS NULL;

COMMIT;
