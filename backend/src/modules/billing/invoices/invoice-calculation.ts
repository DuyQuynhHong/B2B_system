import { conflict } from '../../../common/http-errors.js';
import { SalesDecimal as Decimal } from '../../sales/shared/sales-calculation.js';
import type { Prisma } from '../../../../generated/prisma/client.js';

type Value = string | Prisma.Decimal;

export interface InvoiceSourceLine {
  id: string;
  productId: string;
  quantity: Value;
  unitPrice: Value;
  discountAmount: Value;
  totalAmount: Value;
}

export interface InvoiceDeliveryLine {
  id: string;
  saleOrderItemId: string;
  quantity: Value;
}

export interface PriorInvoiceLine {
  saleOrderItemId: string;
  quantity: Value;
  discountAmount: Value;
  taxAmount: Value;
  totalAmount: Value;
}
const zero = () => new Decimal(0);

export function sourceAmounts(source: InvoiceSourceLine) {
  const base = new Decimal(source.quantity).mul(source.unitPrice).toDecimalPlaces(4);
  const discount = new Decimal(source.discountAmount);
  const net = base.minus(discount);
  const tax = new Decimal(source.totalAmount).minus(net);

  if (
    new Decimal(source.quantity).lte(0) ||
    [base, discount, net, tax].some(
      (value) => !value.isFinite() || value.lt(0) || value.gte('1000000000000000'),
    )
  ) {
    throw conflict('INVOICE_SOURCE_MISMATCH', 'Stored order line amounts are inconsistent');
  }

  return { base, discount, net, tax };
}

// Allocate the remaining net, discount and tax, rather than independently rounding
// gross and discount (which can produce negative tiny invoices). The last portion
// takes every remainder, even after an earlier invoice was voided and recreated.
export function allocateInvoice(
  sources: InvoiceSourceLine[],
  deliveries: InvoiceDeliveryLine[],
  previous: PriorInvoiceLine[],
) {
  let subtotal = zero();
  let discountAmount = zero();
  let taxAmount = zero();
  let totalAmount = zero();
  const seen = new Set<string>();
  const lines = deliveries.map((delivery) => {
    if (seen.has(delivery.saleOrderItemId)) {
      throw conflict(
        'INVOICE_DUPLICATE_DELIVERY_ITEM',
        'A delivery cannot contain the same sales order line twice',
      );
    }

    seen.add(delivery.saleOrderItemId);
    const source = sources.find((item) => item.id === delivery.saleOrderItemId);

    if (!source) {
      throw conflict('INVOICE_SOURCE_MISMATCH', 'Delivery item does not belong to this order');
    }

    const original = sourceAmounts(source);
    const used = previous.filter((item) => item.saleOrderItemId === source.id);
    const usedQuantity = used.reduce((sum, row) => sum.plus(row.quantity), zero());
    const remainingQuantity = new Decimal(source.quantity).minus(usedQuantity);
    const quantity = new Decimal(delivery.quantity);

    if (quantity.lte(0) || quantity.gt(remainingQuantity)) {
      throw conflict(
        'INVOICE_QUANTITY_EXCEEDED',
        'Invoiced quantities cannot exceed the sales order quantity',
      );
    }

    const remainder = (
      value: InstanceType<typeof Decimal>,
      get: (row: PriorInvoiceLine) => InstanceType<typeof Decimal>,
    ) => {
      const remaining = value.minus(used.reduce((sum, row) => sum.plus(get(row)), zero()));

      if (remaining.lt(0)) {
        throw conflict(
          'INVOICE_AMOUNT_EXCEEDED',
          'Previously invoiced amounts exceed the order line snapshot',
        );
      }

      return quantity.eq(remainingQuantity)
        ? remaining
        : remaining.mul(quantity).div(remainingQuantity).toDecimalPlaces(4);
    };
    const net = remainder(original.net, (row) => new Decimal(row.totalAmount).minus(row.taxAmount));
    const discount = remainder(original.discount, (row) => new Decimal(row.discountAmount));
    const tax = remainder(original.tax, (row) => new Decimal(row.taxAmount));
    const total = net.plus(tax);

    subtotal = subtotal.plus(net).plus(discount);
    discountAmount = discountAmount.plus(discount);
    taxAmount = taxAmount.plus(tax);
    totalAmount = totalAmount.plus(total);

    return {
      delivery_item_id: delivery.id,
      product_id: source.productId,
      quantity,
      unit_price: new Decimal(source.unitPrice),
      discount_amount: discount,
      tax_amount: tax,
      total_amount: total,
    };
  });

  if (!lines.length) {
    throw conflict('INVOICE_EMPTY_DELIVERY', 'A delivered batch must contain at least one item');
  }

  if (
    [subtotal, discountAmount, taxAmount, totalAmount].some((value) =>
      value.gte('1000000000000000'),
    )
  ) {
    throw conflict('INVOICE_AMOUNT_OVERFLOW', 'Invoice amounts exceed numeric(19,4) capacity');
  }

  return {
    lines,
    totals: {
      subtotal,
      discount_amount: discountAmount,
      tax_amount: taxAmount,
      total_amount: totalAmount,
    },
  };
}
