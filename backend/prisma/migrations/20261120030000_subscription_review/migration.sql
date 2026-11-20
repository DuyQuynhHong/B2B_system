BEGIN;
ALTER TABLE subscription_payments ADD COLUMN reviewed_by_id uuid REFERENCES users(id) ON DELETE RESTRICT;
ALTER TABLE subscription_payments ADD COLUMN reviewed_at timestamptz;
ALTER TABLE subscription_payments ADD COLUMN rejection_reason text;
CREATE INDEX subscription_payments_reviewer_idx ON subscription_payments(reviewed_by_id);
COMMIT;
