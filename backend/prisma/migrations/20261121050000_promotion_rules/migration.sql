CREATE TYPE "promotion_scope" AS ENUM ('ALL', 'CATEGORY');

ALTER TABLE "promotions"
  ADD COLUMN "branch_id" UUID,
  ADD COLUMN "category_id" UUID,
  ADD COLUMN "max_discount_amount" DECIMAL(20, 4),
  ADD COLUMN "scope" "promotion_scope" NOT NULL DEFAULT 'ALL',
  ADD COLUMN "allow_stacking" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "usage_limit" INTEGER,
  ADD COLUMN "per_customer_limit" INTEGER,
  ADD CONSTRAINT "promotions_usage_limit_check" CHECK ("usage_limit" IS NULL OR "usage_limit" > 0),
  ADD CONSTRAINT "promotions_per_customer_limit_check" CHECK (
    "per_customer_limit" IS NULL OR "per_customer_limit" > 0
  ),
  ADD CONSTRAINT "promotions_scope_category_check" CHECK (
    ("scope" = 'CATEGORY' AND "category_id" IS NOT NULL)
    OR ("scope" = 'ALL' AND "category_id" IS NULL)
  );

ALTER TABLE "promotions"
  ADD CONSTRAINT "promotions_business_id_branch_id_fkey"
  FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches"("business_id", "id")
  ON DELETE NO ACTION ON UPDATE NO ACTION,
  ADD CONSTRAINT "promotions_business_id_category_id_fkey"
  FOREIGN KEY ("business_id", "category_id") REFERENCES "categories"("business_id", "id")
  ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE INDEX "promotions_business_id_branch_id_fkey_idx"
  ON "promotions"("business_id", "branch_id");

CREATE INDEX "promotions_business_id_category_id_fkey_idx"
  ON "promotions"("business_id", "category_id");
