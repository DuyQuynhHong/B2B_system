import { Prisma } from '../../../../generated/prisma/client.js';
import { badRequest } from '../../../common/http-errors.js';
import type { ImportOrderItemDto } from './dto/import-order-item.dto.js';

// quantity(18,3) * money(19,4) can have 37 significant digits before rounding.
// A local constructor avoids changing Decimal precision for other modules.
const Decimal = Prisma.Decimal.clone({ precision: 48, rounding: Prisma.Decimal.ROUND_HALF_UP });
const MONEY_LIMIT = new Decimal('1000000000000000');

export function calculateImportOrder(items: readonly ImportOrderItemDto[]) {
  if (!items.length) {
    throw badRequest('IMPORT_ORDER_ITEMS_REQUIRED', 'At least one order line is required');
  }

  const seen = new Set<string>();
  let totalAmount = new Decimal(0);
  const lines = items.map((item) => {
    const productId = item.productId.toLowerCase();

    if (seen.has(productId)) {
      throw badRequest(
        'IMPORT_ORDER_DUPLICATE_PRODUCT',
        'A product may appear only once per order',
      );
    }

    seen.add(productId);
    const quantity = new Decimal(item.quantity);
    const unitPrice = new Decimal(item.unitPrice);
    const lineTotal = quantity.mul(unitPrice).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

    if (lineTotal.gte(MONEY_LIMIT)) {
      throw badRequest(
        'IMPORT_ORDER_AMOUNT_OVERFLOW',
        'Order line amount exceeds numeric(19,4) capacity',
      );
    }

    totalAmount = totalAmount.plus(lineTotal);

    return { product_id: productId, quantity, unit_price: unitPrice, total_amount: lineTotal };
  });

  if (totalAmount.gte(MONEY_LIMIT)) {
    throw badRequest('IMPORT_ORDER_AMOUNT_OVERFLOW', 'Order total exceeds numeric(19,4) capacity');
  }

  return { lines, totalAmount };
}

export const orderDate = (date: string): Date => new Date(date + 'T00:00:00.000Z');

export function validateExpectedDate(date: Date, expected: Date | null): void {
  if (expected && expected < date) {
    throw badRequest('IMPORT_ORDER_INVALID_DATES', 'Expected date must be on or after order date');
  }
}
