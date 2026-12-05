CREATE FUNCTION prevent_purchase_invoice_source_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM purchase_invoice_scans
    WHERE business_id = OLD.business_id AND purchase_id = OLD.id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Cannot change the supplier or warehouse of a purchase with a source invoice';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER purchases_preserve_invoice_source
BEFORE UPDATE OF supplier_id, warehouse_id ON purchases
FOR EACH ROW WHEN (
  OLD.supplier_id IS DISTINCT FROM NEW.supplier_id OR OLD.warehouse_id IS DISTINCT FROM NEW.warehouse_id
)
EXECUTE FUNCTION prevent_purchase_invoice_source_change();
