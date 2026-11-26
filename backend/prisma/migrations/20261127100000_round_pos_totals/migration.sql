ALTER TABLE orders
  ADD COLUMN rounding_adjustment numeric(20, 4) NOT NULL DEFAULT 0,
  DROP CONSTRAINT orders_total_with_shipping_check,
  ADD CONSTRAINT orders_total_with_shipping_check CHECK (
    total_amount = subtotal - discount_amount - promotion_discount_amount
      + tax_amount + shipping_fee + rounding_adjustment
    AND (
      rounding_adjustment = 0
      OR (
        channel = 'POS'
        AND total_amount = round(
          subtotal - discount_amount - promotion_discount_amount + tax_amount + shipping_fee
        )
      )
    )
  );

ALTER TABLE invoices
  ADD COLUMN rounding_adjustment numeric(20, 4) NOT NULL DEFAULT 0,
  DROP CONSTRAINT invoices_total_with_shipping_check,
  ADD CONSTRAINT invoices_total_with_shipping_check CHECK (
    total_amount = subtotal - discount_amount + tax_amount + shipping_fee + rounding_adjustment
    AND (
      rounding_adjustment = 0
      OR total_amount = round(subtotal - discount_amount + tax_amount + shipping_fee)
    )
  );
