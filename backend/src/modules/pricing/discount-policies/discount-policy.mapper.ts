import type { discount_policies } from '../../../../generated/prisma/client.js';

const isoDate = (value: Date) => value.toISOString().slice(0, 10);

export const toDiscountPolicyResponse = (row: discount_policies) => ({
  id: row.id,
  name: row.name,
  discountType: row.discount_type,
  discountValue: row.discount_value.toFixed(4),
  minQuantity: row.min_quantity?.toFixed(3) ?? null,
  maxQuantity: row.max_quantity?.toFixed(3) ?? null,
  startDate: isoDate(row.start_date),
  endDate: row.end_date ? isoDate(row.end_date) : null,
  status: row.status,
  customerGroupId: row.customer_group_id,
  productId: row.product_id,
});
