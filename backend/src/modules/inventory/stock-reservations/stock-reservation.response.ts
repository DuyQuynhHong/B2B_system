import { ApiProperty } from '@nestjs/swagger';
import type { stock_reservations } from '../../../../generated/prisma/client.js';
import { reservation_status } from '../../../../generated/prisma/enums.js';

export const mapReservation = (row: stock_reservations) => ({
  id: row.id,
  saleOrderItemId: row.sale_order_item_id,
  quantity: row.quantity.toFixed(3),
  status: row.status,
  releaseReason: row.release_reason,
  createdAt: row.created_at.toISOString(),
});

export class StockReservationResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  saleOrderItemId!: string;

  @ApiProperty()
  quantity!: string;

  @ApiProperty({ enum: reservation_status })
  status!: reservation_status;

  @ApiProperty({ type: String, nullable: true })
  releaseReason!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}
