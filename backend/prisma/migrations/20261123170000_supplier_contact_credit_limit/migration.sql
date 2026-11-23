ALTER TABLE suppliers
ADD COLUMN contact_name VARCHAR(250),
ADD COLUMN credit_limit NUMERIC(16, 0),
ADD CONSTRAINT suppliers_credit_limit_nonnegative CHECK (credit_limit >= 0);
