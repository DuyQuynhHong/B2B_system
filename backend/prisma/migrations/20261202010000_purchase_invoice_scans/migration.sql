CREATE TABLE "purchase_invoice_scans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "business_id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "uploaded_by" UUID NOT NULL,
    "purchase_id" UUID,
    "file_name" VARCHAR(200) NOT NULL,
    "content_type" VARCHAR(100) NOT NULL,
    "file_hash" CHAR(64) NOT NULL,
    "source" BYTEA NOT NULL,
    "extraction" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "purchase_invoice_scans_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "purchase_invoice_scans_business_id_fkey"
        FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
    CONSTRAINT "purchase_invoice_scans_business_id_purchase_id_fkey"
        FOREIGN KEY ("business_id", "purchase_id") REFERENCES "purchases"("business_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION
);

CREATE UNIQUE INDEX "purchase_invoice_scans_business_id_purchase_id_key"
    ON "purchase_invoice_scans"("business_id", "purchase_id");
CREATE UNIQUE INDEX "purchase_invoice_scans_source_key"
    ON "purchase_invoice_scans"("business_id", "supplier_id", "warehouse_id", "file_hash");
