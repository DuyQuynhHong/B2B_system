UPDATE "orders"
SET "fulfillment_type" = CASE WHEN "channel" = 'POS' THEN 'PICKUP' ELSE 'DELIVERY' END;