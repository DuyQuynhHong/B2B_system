import { Prisma } from '../../../../generated/prisma/client.js';
import { productSummarySelect } from '../../catalog/shared/responses/product-summary.response.js';

export const productSelect = (warehouseId: string) =>
  ({
    ...productSummarySelect,
    updated_at: true,
    inventory: {
      where: { warehouse_id: warehouseId },
      select: { quantity: true, reserved_quantity: true, updated_at: true },
    },
  }) satisfies Prisma.productsSelect;

type StockProduct = Prisma.productsGetPayload<{ select: ReturnType<typeof productSelect> }>;

export const mapStock = (row: StockProduct) => {
  const stock = row.inventory[0];
  const quantity = stock?.quantity ?? new Prisma.Decimal(0);
  const reserved = stock?.reserved_quantity ?? new Prisma.Decimal(0);

  return {
    product: { id: row.id, code: row.code, name: row.name, unit: row.unit },
    quantity: quantity.toFixed(3),
    reservedQuantity: reserved.toFixed(3),
    availableQuantity: quantity.minus(reserved).toFixed(3),
    updatedAt: (stock?.updated_at ?? row.updated_at).toISOString(),
  };
};
