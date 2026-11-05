import { Prisma, type import_orders } from '../../../../generated/prisma/client.js';
import { toSupplierResponse } from '../suppliers/supplier.mapper.js';
import type {
  ImportOrderDetailResponse,
  ImportOrderResponse,
} from './import-order-response.interface.js';

export const importOrderDetailInclude = {
  suppliers: true,
  import_order_items: {
    orderBy: { id: 'asc' },
    include: { products: { select: { id: true, code: true, name: true, unit: true } } },
  },
} as const satisfies Prisma.import_ordersInclude;

export type ImportOrderDetail = Prisma.import_ordersGetPayload<{
  include: typeof importOrderDetailInclude;
}>;

export function toImportOrderResponse(row: import_orders): ImportOrderResponse {
  return {
    id: row.id,
    code: row.code,
    supplierId: row.supplier_id,
    createdBy: row.created_by,
    status: row.status,
    orderDate: row.order_date.toISOString().slice(0, 10),
    expectedDate: row.expected_date?.toISOString().slice(0, 10) ?? null,
    totalAmount: row.total_amount.toString(),
    note: row.note,
  };
}

export function toImportOrderDetailResponse(row: ImportOrderDetail): ImportOrderDetailResponse {
  return {
    ...toImportOrderResponse(row),
    supplier: toSupplierResponse(row.suppliers),
    items: row.import_order_items.map((item) => ({
      id: item.id,
      product: item.products,
      quantity: item.quantity.toString(),
      unitPrice: item.unit_price.toString(),
      receivedQuantity: item.received_quantity.toString(),
      remainingQuantity: item.quantity.minus(item.received_quantity).toString(),
      totalAmount: item.total_amount.toString(),
    })),
  };
}
