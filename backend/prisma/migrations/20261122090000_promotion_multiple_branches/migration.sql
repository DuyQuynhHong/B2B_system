CREATE TABLE "promotion_branches" (
  "business_id" UUID NOT NULL,
  "promotion_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "promotion_branches_pkey" PRIMARY KEY ("business_id", "promotion_id", "branch_id"),
  CONSTRAINT "promotion_branches_business_id_fkey"
    FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT "promotion_branches_business_id_promotion_id_fkey"
    FOREIGN KEY ("business_id", "promotion_id") REFERENCES "promotions"("business_id", "id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "promotion_branches_business_id_branch_id_fkey"
    FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches"("business_id", "id") ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE INDEX "promotion_branches_business_id_branch_id_idx"
  ON "promotion_branches"("business_id", "branch_id");

INSERT INTO "promotion_branches" ("business_id", "promotion_id", "branch_id")
SELECT "business_id", "id", "branch_id"
FROM "promotions"
WHERE "branch_id" IS NOT NULL;
