ALTER TABLE "customers"
  ADD COLUMN "gender" VARCHAR(10),
  ADD COLUMN "birth_date" DATE,
  ADD CONSTRAINT "customers_gender_check" CHECK ("gender" IN ('MALE', 'FEMALE', 'OTHER'));
