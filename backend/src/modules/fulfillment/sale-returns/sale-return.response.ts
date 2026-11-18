import { ApiProperty } from '@nestjs/swagger';
import { Prisma, type sale_returns } from '../../../../generated/prisma/client.js';
import { return_item_condition, sale_return_status } from '../../../../generated/prisma/enums.js';
import {
  productSummarySelect,
  ProductSummaryModel,
} from '../../catalog/shared/responses/product-summary.response.js';
import { ApprovalRequestResponseModel } from '../../approvals/approval-request.response.js';

export const saleReturnInclude = {
  sale_return_items: {
    orderBy: { id: 'asc' as const },
    include: { sale_order_items: { include: { products: { select: productSummarySelect } } } },
  },
} satisfies Prisma.sale_returnsInclude;

export type SaleReturnDetail = Prisma.sale_returnsGetPayload<{ include: typeof saleReturnInclude }>;

export const mapSaleReturn = (row: sale_returns) => ({
  id: row.id,
  code: row.code,
  salesOrderId: row.sales_order_id,
  createdBy: row.created_by,
  requestedByContactId: row.requested_by_contact_id,
  status: row.status,
  reason: row.reason,
  createdAt: row.created_at.toISOString(),
});

export const mapSaleReturnDetail = (row: SaleReturnDetail) => ({
  ...mapSaleReturn(row),
  items: row.sale_return_items.map((item) => ({
    id: item.id,
    saleOrderItemId: item.sale_order_item_id,
    product: item.sale_order_items.products,
    quantity: item.quantity.toFixed(3),
    condition: item.condition,
    note: item.note,
  })),
});

export class SaleReturnResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty({ format: 'uuid' })
  salesOrderId!: string;

  @ApiProperty({ format: 'uuid' })
  createdBy!: string;

  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  requestedByContactId!: string | null;

  @ApiProperty({ enum: sale_return_status })
  status!: sale_return_status;

  @ApiProperty()
  reason!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class SaleReturnItemModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  saleOrderItemId!: string;

  @ApiProperty({ type: () => ProductSummaryModel })
  product!: ProductSummaryModel;

  @ApiProperty()
  quantity!: string;

  @ApiProperty({ enum: return_item_condition })
  condition!: return_item_condition;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;
}

export class SaleReturnDetailModel extends SaleReturnResponseModel {
  @ApiProperty({ type: () => [SaleReturnItemModel] })
  items!: SaleReturnItemModel[];
}

export class SubmitSaleReturnModel {
  @ApiProperty({ type: () => SaleReturnDetailModel })
  saleReturn!: SaleReturnDetailModel;

  @ApiProperty({ type: () => ApprovalRequestResponseModel })
  approval!: ApprovalRequestResponseModel;
}

export class ReturnInventoryChangeModel {
  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty()
  restockedQuantity!: string;

  @ApiProperty()
  beforeQuantity!: string;

  @ApiProperty()
  afterQuantity!: string;
}

export class ReceiveSaleReturnModel {
  @ApiProperty({ type: () => SaleReturnDetailModel })
  saleReturn!: SaleReturnDetailModel;

  @ApiProperty({ type: () => [ReturnInventoryChangeModel] })
  inventoryChanges!: ReturnInventoryChangeModel[];
}
