CREATE TABLE registration_otp_challenges (
  id uuid PRIMARY KEY,
  email varchar(254) NOT NULL UNIQUE,
  binding varchar(64) NOT NULL,
  code_hash varchar(64) NOT NULL,
  expires_at timestamptz(6) NOT NULL,
  sent_at timestamptz(6) NOT NULL,
  sends integer NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  used_at timestamptz(6)
);
