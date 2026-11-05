import { ApiProperty } from '@nestjs/swagger';
import { import_order_status } from '../../../../generated/prisma/enums.js';
import { SupplierResponseModel } from '../suppliers/supplier-response.model.js';
import type {
  ImportOrderResponse,
  ImportOrderDetailResponse,
  ImportOrderItemResponse,
} from './import-order-response.interface.js';

export class ImportOrderProductModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  unit!: string;
}

export class ImportOrderItemResponseModel implements ImportOrderItemResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: () => ImportOrderProductModel })
  product!: ImportOrderProductModel;

  @ApiProperty({ type: String })
  quantity!: string;

  @ApiProperty({ type: String })
  unitPrice!: string;

  @ApiProperty({ type: String })
  receivedQuantity!: string;

  @ApiProperty({ type: String })
  remainingQuantity!: string;

  @ApiProperty({ type: String })
  totalAmount!: string;
}

export class ImportOrderResponseModel implements ImportOrderResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty({ format: 'uuid' })
  supplierId!: string;

  @ApiProperty({ format: 'uuid' })
  createdBy!: string;

  @ApiProperty({ enum: import_order_status })
  status!: import_order_status;

  @ApiProperty({ type: String, format: 'date' })
  orderDate!: string;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  expectedDate!: string | null;

  @ApiProperty({ type: String })
  totalAmount!: string;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;
}

export class ImportOrderDetailResponseModel
  extends ImportOrderResponseModel
  implements ImportOrderDetailResponse
{
  @ApiProperty({ type: () => SupplierResponseModel })
  supplier!: SupplierResponseModel;

  @ApiProperty({ type: () => [ImportOrderItemResponseModel] })
  items!: ImportOrderItemResponseModel[];
}
