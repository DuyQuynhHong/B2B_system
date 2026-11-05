import { Prisma } from '../../../../generated/prisma/client.js';
import { badRequest } from '../../../common/http-errors.js';

export const SalesDecimal = Prisma.Decimal.clone({
  precision: 48,
  rounding: Prisma.Decimal.ROUND_HALF_UP,
});
type DecimalValue = Prisma.Decimal | string | number;

export interface PricedInput {
  productId: string;
  quantity: DecimalValue;
  unitPrice: DecimalValue;
  discountPercent?: DecimalValue;
  taxPercent?: DecimalValue;
}
const money = (value: InstanceType<typeof SalesDecimal>) => value.toDecimalPlaces(4);
const capacity = (value: InstanceType<typeof SalesDecimal>) => {
  if (!value.isFinite() || value.isNegative() || value.gte('1000000000000000')) {
    throw badRequest('SALES_AMOUNT_OVERFLOW', 'Sales amount exceeds numeric(19,4) capacity');
  }

  return value;
};

export function calculateSales(items: readonly PricedInput[]) {
  if (!items.length) {
    throw badRequest('SALES_ITEMS_REQUIRED', 'At least one product is required');
  }

  const seen = new Set<string>();
  let subtotal = new SalesDecimal(0);
  let discount = new SalesDecimal(0);
  let tax = new SalesDecimal(0);
  let total = new SalesDecimal(0);
  const lines = items.map((item) => {
    const id = item.productId.toLowerCase();

    if (seen.has(id)) {
      throw badRequest('SALES_DUPLICATE_PRODUCT', 'A product may appear only once per document');
    }

    seen.add(id);
    const quantity = new SalesDecimal(item.quantity);
    const unitPrice = new SalesDecimal(item.unitPrice);
    const discountPercent = new SalesDecimal(item.discountPercent ?? 0);
    const taxPercent = new SalesDecimal(item.taxPercent ?? 0);

    if (
      !quantity.isFinite() ||
      quantity.lte(0) ||
      quantity.gte('1000000000000000') ||
      quantity.decimalPlaces() > 3 ||
      !unitPrice.isFinite() ||
      unitPrice.lt(0) ||
      unitPrice.decimalPlaces() > 4 ||
      !discountPercent.isFinite() ||
      discountPercent.lt(0) ||
      discountPercent.gt(100) ||
      discountPercent.decimalPlaces() > 2 ||
      !taxPercent.isFinite() ||
      taxPercent.lt(0) ||
      taxPercent.gt(100) ||
      taxPercent.decimalPlaces() > 2
    ) {
      throw badRequest('SALES_INVALID_LINE', 'Invalid quantity, unit price or percentage');
    }

    capacity(unitPrice);
    const base = capacity(money(quantity.mul(unitPrice)));
    const lineDiscount = money(base.mul(discountPercent).div(100));
    const lineTax = money(base.minus(lineDiscount).mul(taxPercent).div(100));
    const lineTotal = capacity(base.minus(lineDiscount).plus(lineTax));

    subtotal = subtotal.plus(base);
    discount = discount.plus(lineDiscount);
    tax = tax.plus(lineTax);
    total = total.plus(lineTotal);

    return {
      product_id: id,
      quantity,
      unit_price: unitPrice,
      discount_percent: discountPercent,
      discount_amount: lineDiscount,
      tax_percent: taxPercent,
      total_amount: lineTotal,
    };
  });

  return {
    lines,
    totals: {
      subtotal: capacity(subtotal),
      discount_amount: capacity(discount),
      tax_amount: capacity(tax),
      total_amount: capacity(total),
    },
  };
}
