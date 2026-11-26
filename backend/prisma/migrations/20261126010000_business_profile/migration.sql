ALTER TABLE "businesses"
  ADD COLUMN "contact_phone" VARCHAR(30),
  ADD COLUMN "email" VARCHAR(254),
  ADD COLUMN "address" TEXT,
  ADD COLUMN "logo_data_url" TEXT,
  ADD COLUMN "bank_name" VARCHAR(100),
  ADD COLUMN "bank_account_number" VARCHAR(50),
  ADD COLUMN "bank_account_holder" VARCHAR(200);
