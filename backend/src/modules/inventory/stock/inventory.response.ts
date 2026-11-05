import { ApiProperty } from '@nestjs/swagger';
import { inventory_transaction_type } from '../../../../generated/prisma/enums.js';
import { ProductSummaryModel } from '../../catalog/shared/responses/product-summary.response.js';

export class InventoryResponseModel {
  @ApiProperty({ type: () => ProductSummaryModel })
  product!: ProductSummaryModel;

  @ApiProperty()
  quantity!: string;

  @ApiProperty()
  reservedQuantity!: string;

  @ApiProperty()
  availableQuantity!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}

export class AvailabilityResponseModel {
  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty()
  requestedQuantity!: string;

  @ApiProperty()
  quantity!: string;

  @ApiProperty()
  reservedQuantity!: string;

  @ApiProperty()
  availableQuantity!: string;

  @ApiProperty()
  shortageQuantity!: string;

  @ApiProperty()
  sufficient!: boolean;
}

export class InventoryTransactionResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty({ enum: inventory_transaction_type })
  type!: inventory_transaction_type;

  @ApiProperty()
  quantity!: string;

  @ApiProperty({ type: String, nullable: true })
  referenceType!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  referenceId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;

  @ApiProperty({ format: 'uuid' })
  createdBy!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}
