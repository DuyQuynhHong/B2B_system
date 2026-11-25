ALTER TYPE "promotion_scope" ADD VALUE 'PRODUCT';

ALTER TABLE "promotions"
  ADD COLUMN "category_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  ADD COLUMN "product_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  DROP CONSTRAINT "promotions_scope_category_check";

UPDATE "promotions"
SET "category_ids" = ARRAY["category_id"]
WHERE "category_id" IS NOT NULL;

ALTER TABLE "promotions"
  ADD CONSTRAINT "promotions_scope_targets_check" CHECK (
    ("scope"::text = 'ALL' AND "category_id" IS NULL AND cardinality("category_ids") = 0 AND cardinality("product_ids") = 0)
    OR ("scope"::text = 'CATEGORY' AND ("category_id" IS NOT NULL OR cardinality("category_ids") > 0) AND cardinality("product_ids") = 0)
    OR ("scope"::text = 'PRODUCT' AND "category_id" IS NULL AND cardinality("category_ids") = 0 AND cardinality("product_ids") > 0)
  );

ALTER TABLE "orders"
  ADD COLUMN "second_promotion_id" UUID,
  ADD CONSTRAINT "orders_second_promotion_fkey" FOREIGN KEY ("business_id", "second_promotion_id")
    REFERENCES "promotions" ("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION,
  ADD CONSTRAINT "orders_distinct_promotions_check" CHECK (
    "second_promotion_id" IS NULL OR ("promotion_id" IS NOT NULL AND "second_promotion_id" <> "promotion_id")
  );

CREATE INDEX "orders_second_promotion_idx" ON "orders" ("business_id", "second_promotion_id");
