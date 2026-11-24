ALTER TABLE "stock_adjustments"
  ADD COLUMN "adjustment_branch_id" UUID,
  ADD CONSTRAINT "stock_adjustments_adjustment_branch_fkey"
    FOREIGN KEY ("business_id", "adjustment_branch_id") REFERENCES "branches" ("business_id", "id")
    ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE INDEX "stock_adjustments_adjustment_branch_idx"
  ON "stock_adjustments" ("business_id", "adjustment_branch_id");
