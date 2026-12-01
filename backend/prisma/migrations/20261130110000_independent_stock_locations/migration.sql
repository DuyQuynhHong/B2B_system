BEGIN;

-- Existing inventory and movement history remain at their original warehouses.
UPDATE warehouses SET branch_id = NULL WHERE branch_id IS NOT NULL;

-- Branch balances use the same inventory ledger and movement rules as warehouse balances.
INSERT INTO warehouses (id, business_id, branch_id, code, name, status)
SELECT id, business_id, id, 'BRANCH-STOCK-' || id, name, status
FROM branches;

ALTER TABLE warehouses ADD CONSTRAINT warehouses_branch_stock_identity_check
  CHECK (branch_id IS NULL OR (id = branch_id AND NOT is_damaged_warehouse));

CREATE FUNCTION sync_branch_stock_location() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO warehouses (id, business_id, branch_id, code, name, status)
    VALUES (NEW.id, NEW.business_id, NEW.id, 'BRANCH-STOCK-' || NEW.id, NEW.name, NEW.status);
  ELSIF NEW.name IS DISTINCT FROM OLD.name OR NEW.status IS DISTINCT FROM OLD.status THEN
    UPDATE warehouses SET name = NEW.name, status = NEW.status, updated_at = now()
    WHERE id = NEW.id AND business_id = NEW.business_id AND branch_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER branches_sync_stock_location
AFTER INSERT OR UPDATE OF name, status ON branches
FOR EACH ROW EXECUTE FUNCTION sync_branch_stock_location();

ALTER TABLE stock_transfer_items ADD COLUMN note text;

COMMIT;
