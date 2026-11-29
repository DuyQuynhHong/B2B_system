CREATE FUNCTION create_walk_in_customer() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO customers (business_id, code, name, gender, created_at, updated_at)
  VALUES (NEW.id, 'KH_VANGLAI', 'Khách vãng lai', 'OTHER', NEW.created_at, NEW.created_at);
  RETURN NEW;
END;
$$;

CREATE TRIGGER businesses_create_walk_in_customer
AFTER INSERT ON businesses
FOR EACH ROW EXECUTE FUNCTION create_walk_in_customer();

INSERT INTO customers (business_id, code, name, gender, created_at, updated_at)
SELECT id, 'KH_VANGLAI', 'Khách vãng lai', 'OTHER', created_at, created_at
FROM businesses
ON CONFLICT (business_id, code) DO NOTHING;
