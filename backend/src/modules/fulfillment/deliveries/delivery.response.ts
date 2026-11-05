import { ApiProperty } from '@nestjs/swagger';
import type { Prisma, deliveries } from '../../../../generated/prisma/client.js';
import { delivery_status } from '../../../../generated/prisma/enums.js';
import {
  productSummarySelect,
  ProductSummaryModel,
} from '../../catalog/shared/responses/product-summary.response.js';

export const deliveryInclude = {
  delivery_items: {
    include: { sale_order_items: { include: { products: { select: productSummarySelect } } } },
    orderBy: { id: 'asc' as const },
  },
} satisfies Prisma.deliveriesInclude;

export type DeliveryDetail = Prisma.deliveriesGetPayload<{ include: typeof deliveryInclude }>;

export const mapDelivery = (row: deliveries) => ({
  id: row.id,
  code: row.code,
  salesOrderId: row.sales_order_id,
  batchNo: row.batch_no,
  assignedTo: row.assigned_to,
  status: row.status,
  deliveryDate: row.delivery_date?.toISOString().slice(0, 10) ?? null,
  deliveredAt: row.delivered_at?.toISOString() ?? null,
  receivedBy: row.received_by,
  failureReason: row.failure_reason,
  cancelReason: row.cancel_reason,
  shippingAddressId: row.shipping_address_id,
  note: row.note,
});

export const mapDeliveryDetail = (row: DeliveryDetail) => ({
  ...mapDelivery(row),
  items: row.delivery_items.map((item) => ({
    id: item.id,
    saleOrderItemId: item.sale_order_item_id,
    product: item.sale_order_items.products,
    quantity: item.quantity.toFixed(3),
  })),
});

export class DeliveryResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty({ format: 'uuid' })
  salesOrderId!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Server-generated for new batches; legacy records may be null',
  })
  batchNo!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  assignedTo!: string | null;

  @ApiProperty({ enum: delivery_status })
  status!: delivery_status;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  deliveryDate!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  deliveredAt!: string | null;

  @ApiProperty({ type: String, nullable: true })
  receivedBy!: string | null;

  @ApiProperty({ type: String, nullable: true })
  failureReason!: string | null;

  @ApiProperty({ type: String, nullable: true })
  cancelReason!: string | null;

  @ApiProperty({ format: 'uuid' })
  shippingAddressId!: string;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;
}

export class DeliveryItemResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  saleOrderItemId!: string;

  @ApiProperty({ type: () => ProductSummaryModel })
  product!: ProductSummaryModel;

  @ApiProperty()
  quantity!: string;
}

export class DeliveryDetailResponseModel extends DeliveryResponseModel {
  @ApiProperty({ type: () => [DeliveryItemResponseModel] })
  items!: DeliveryItemResponseModel[];
}

export class DeliveryStockChangeModel {
  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty()
  beforeQuantity!: string;

  @ApiProperty()
  shippedQuantity!: string;

  @ApiProperty()
  afterQuantity!: string;

  @ApiProperty()
  beforeReservedQuantity!: string;

  @ApiProperty()
  afterReservedQuantity!: string;
}

export class ShipDeliveryResponseModel {
  @ApiProperty({ type: () => DeliveryDetailResponseModel })
  delivery!: DeliveryDetailResponseModel;

  @ApiProperty({ type: () => [DeliveryStockChangeModel] })
  inventoryChanges!: DeliveryStockChangeModel[];
}
