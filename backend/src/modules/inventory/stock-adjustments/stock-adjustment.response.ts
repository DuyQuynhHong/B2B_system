import { ApiProperty } from '@nestjs/swagger';
import { Prisma, type stock_adjustments } from '../../../../generated/prisma/client.js';
import { stock_adjustment_status } from '../../../../generated/prisma/enums.js';
import { ApprovalRequestResponseModel } from '../../approvals/approval-request.response.js';

export const adjustmentInclude = {
  stock_adjustment_items: { orderBy: { id: 'asc' as const } },
} satisfies Prisma.stock_adjustmentsInclude;

export type AdjustmentDetail = Prisma.stock_adjustmentsGetPayload<{
  include: typeof adjustmentInclude;
}>;

export const mapAdjustment = (row: stock_adjustments) => ({
  id: row.id,
  code: row.code,
  status: row.status,
  reason: row.reason,
  createdBy: row.created_by,
  createdAt: row.created_at.toISOString(),
});

export const mapAdjustmentDetail = (row: AdjustmentDetail) => ({
  ...mapAdjustment(row),
  items: row.stock_adjustment_items.map((item) => ({
    id: item.id,
    productId: item.product_id,
    systemQuantity: item.system_quantity.toFixed(3),
    actualQuantity: item.actual_quantity.toFixed(3),
    difference: item.difference.toFixed(3),
  })),
});

export class StockAdjustmentItemModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty()
  systemQuantity!: string;

  @ApiProperty()
  actualQuantity!: string;

  @ApiProperty()
  difference!: string;
}

export class StockAdjustmentResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty({ enum: stock_adjustment_status })
  status!: stock_adjustment_status;

  @ApiProperty()
  reason!: string;

  @ApiProperty({ format: 'uuid' })
  createdBy!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class StockAdjustmentDetailModel extends StockAdjustmentResponseModel {
  @ApiProperty({ type: () => [StockAdjustmentItemModel] })
  items!: StockAdjustmentItemModel[];
}

export class SubmitStockAdjustmentModel {
  @ApiProperty({ type: () => StockAdjustmentDetailModel })
  adjustment!: StockAdjustmentDetailModel;

  @ApiProperty({ type: () => ApprovalRequestResponseModel })
  approval!: ApprovalRequestResponseModel;
}

export class AdjustmentInventoryChangeModel {
  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty()
  beforeQuantity!: string;

  @ApiProperty()
  difference!: string;

  @ApiProperty()
  afterQuantity!: string;
}

export class PostStockAdjustmentModel {
  @ApiProperty({ type: () => StockAdjustmentDetailModel })
  adjustment!: StockAdjustmentDetailModel;

  @ApiProperty({ type: () => [AdjustmentInventoryChangeModel] })
  inventoryChanges!: AdjustmentInventoryChangeModel[];
}
