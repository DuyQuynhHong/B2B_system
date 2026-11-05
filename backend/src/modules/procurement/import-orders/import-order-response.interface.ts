import type { import_order_status } from '../../../../generated/prisma/enums.js';
import type { SupplierResponse } from '../suppliers/supplier-response.interface.js';

export interface ImportOrderResponse {
  id: string;
  code: string;
  supplierId: string;
  createdBy: string;
  status: import_order_status;
  orderDate: string;
  expectedDate: string | null;
  totalAmount: string;
  note: string | null;
}

export interface ImportOrderItemResponse {
  id: string;
  product: { id: string; code: string; name: string; unit: string };
  quantity: string;
  unitPrice: string;
  receivedQuantity: string;
  remainingQuantity: string;
  totalAmount: string;
}

export interface ImportOrderDetailResponse extends ImportOrderResponse {
  supplier: SupplierResponse;
  items: ImportOrderItemResponse[];
}
