CREATE TABLE pos_payos_checkouts (
  order_id uuid PRIMARY KEY,
  business_id uuid NOT NULL,
  provider_code bigint NOT NULL UNIQUE,
  request_hash char(64) NOT NULL,
  amount numeric(20, 4) NOT NULL CHECK (amount > 0 AND amount = trunc(amount)),
  expires_at timestamptz NOT NULL,
  link_id varchar(100) UNIQUE,
  qr_code text,
  last_checked_at timestamptz,
  status varchar(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'CANCELLED')),
  UNIQUE (business_id, order_id),
  FOREIGN KEY (business_id, order_id) REFERENCES orders (business_id, id)
);

CREATE INDEX pos_payos_checkouts_business_id_status_expires_at_idx
  ON pos_payos_checkouts (business_id, status, expires_at);

CREATE FUNCTION lock_order_waiting_for_payos() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pos_payos_checkouts
    WHERE order_id = OLD.id AND business_id = OLD.business_id AND status = 'PENDING'
  ) THEN
    RAISE EXCEPTION 'Order is waiting for payOS' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER orders_lock_waiting_for_payos
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION lock_order_waiting_for_payos();
