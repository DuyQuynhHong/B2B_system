CREATE TABLE login_otp_challenges (
  id uuid PRIMARY KEY,
  business_id uuid NOT NULL,
  user_id uuid NOT NULL,
  binding varchar(64) NOT NULL,
  code_hash varchar(64) NOT NULL,
  expires_at timestamptz(6) NOT NULL,
  sent_at timestamptz(6) NOT NULL,
  sends integer NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  used_at timestamptz(6),
  UNIQUE (business_id, user_id),
  FOREIGN KEY (business_id, user_id) REFERENCES users(business_id, id) ON DELETE CASCADE
);
