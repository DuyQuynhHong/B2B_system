CREATE TABLE "management_digests" (
    "business_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "delivery_day" DATE,
    "delivery_email" VARCHAR(254),
    "delivery_text" TEXT,
    "sent_at" TIMESTAMPTZ(6),
    "retry_at" TIMESTAMPTZ(6),

    CONSTRAINT "management_digests_pkey" PRIMARY KEY ("business_id", "user_id"),
    CONSTRAINT "management_digests_business_id_user_id_fkey"
        FOREIGN KEY ("business_id", "user_id") REFERENCES "users"("business_id", "id")
        ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE INDEX "management_digests_enabled_retry_at_idx" ON "management_digests"("enabled", "retry_at");
