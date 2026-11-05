import { ApiProperty } from '@nestjs/swagger';
import type { Prisma, product_receipts } from '../../../../generated/prisma/client.js';
import { receipt_status } from '../../../../generated/prisma/enums.js';
import {
  ProductSummaryModel,
  productSummarySelect,
} from '../../catalog/shared/responses/product-summary.response.js';

export const receiptInclude = {
  product_receipt_items: {
    include: { import_order_items: { include: { products: { select: productSummarySelect } } } },
    orderBy: { id: 'asc' as const },
  },
} satisfies Prisma.product_receiptsInclude;

export type ReceiptDetail = Prisma.product_receiptsGetPayload<{ include: typeof receiptInclude }>;

export const mapReceipt = (row: product_receipts) => ({
  id: row.id,
  code: row.code,
  importOrderId: row.import_order_id,
  receivedDate: row.received_date.toISOString().slice(0, 10),
  status: row.status,
  note: row.note,
  receivedBy: row.received_by,
});

export const mapReceiptDetail = (row: ReceiptDetail) => ({
  ...mapReceipt(row),
  items: row.product_receipt_items.map((item) => ({
    id: item.id,
    importOrderItemId: item.import_order_item_id,
    product: item.import_order_items.products,
    quantity: item.quantity.toFixed(3),
    note: item.note,
  })),
});

export class ProductReceiptResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty({ format: 'uuid' })
  importOrderId!: string;

  @ApiProperty({ format: 'date' })
  receivedDate!: string;

  @ApiProperty({ enum: receipt_status })
  status!: receipt_status;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;

  @ApiProperty({ format: 'uuid' })
  receivedBy!: string;
}

export class ProductReceiptItemResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  importOrderItemId!: string;

  @ApiProperty({ type: () => ProductSummaryModel })
  product!: ProductSummaryModel;

  @ApiProperty()
  quantity!: string;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;
}

export class ProductReceiptDetailResponseModel extends ProductReceiptResponseModel {
  @ApiProperty({ type: () => [ProductReceiptItemResponseModel] })
  items!: ProductReceiptItemResponseModel[];
}

export class ReceiptInventoryChangeModel {
  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty()
  beforeQuantity!: string;

  @ApiProperty()
  delta!: string;

  @ApiProperty()
  afterQuantity!: string;
}

export class PostProductReceiptResponseModel {
  @ApiProperty({ type: () => ProductReceiptDetailResponseModel })
  receipt!: ProductReceiptDetailResponseModel;

  @ApiProperty({ type: () => [ReceiptInventoryChangeModel] })
  inventoryChanges!: ReceiptInventoryChangeModel[];

  @ApiProperty({ enum: ['PARTIALLY_RECEIVED', 'RECEIVED'] })
  importOrderStatus!: string;
}
