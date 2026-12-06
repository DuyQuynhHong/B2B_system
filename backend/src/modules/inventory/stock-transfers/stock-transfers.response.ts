import type { StreamableFile } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import { StockTransferRecordResponse } from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportStockTransfersResponse = StreamableFile;

export { InventoryTransactionRecordResponse as ListStockTransferInventoryTransactionsResponse } from '../../../common/responses/entities.response.js';

class TransferLocationResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: ['branch', 'warehouse'] })
  type!: 'branch' | 'warehouse';
}

export class ListTransferLocationsResponse extends TransferLocationResponse {
  @ApiProperty({ type: 'string', format: 'uuid', nullable: true })
  branchId!: string | null;

  @ApiProperty({ enum: ['ACTIVE', 'INACTIVE'] })
  status!: string;

  @ApiProperty()
  canSend!: boolean;
}

export class ListTransferSourceStockResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty({ type: 'string', nullable: true })
  sku!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  imageUrl!: string | null;

  @ApiProperty({ type: 'string' })
  availableQuantity!: string;

  @ApiPropertyOptional({ type: 'string', description: 'Requires data.cost.read' })
  averageCost?: string;
}

export class ListStockTransfersResponse extends StockTransferRecordResponse {
  @ApiProperty({ type: TransferLocationResponse })
  source!: TransferLocationResponse;

  @ApiProperty({ type: TransferLocationResponse })
  target!: TransferLocationResponse;

  @ApiProperty({ type: 'object', additionalProperties: true })
  creator!: { id: string; fullName: string; phone?: string | null };

  @ApiProperty()
  itemCount!: number;

  @ApiProperty({ type: 'string' })
  totalQuantity!: string;

  @ApiProperty()
  canManageSource!: boolean;

  @ApiProperty()
  canManageTarget!: boolean;
}

export {
  StockTransferDetailResponse as AddStockTransferItemResponse,
  StockTransferDetailResponse as CancelStockTransferResponse,
  StockCheckResponse as CheckStockTransferResponse,
  StockTransferDetailResponse as CreateStockTransferResponse,
  StockTransferDetailResponse as GetStockTransferResponse,
  StockTransferDetailResponse as ReceiveStockTransferResponse,
  StockTransferDetailResponse as RemoveStockTransferItemResponse,
  StockTransferDetailResponse as SendStockTransferResponse,
  StockTransferDetailResponse as UpdateStockTransferItemResponse,
  StockTransferDetailResponse as UpdateStockTransferResponse,
} from '../../../common/responses/operations.response.js';

export type ExportStockTransfersOutput = ExportStockTransfersResponse;

export type ListStockTransfersOutput = PaginatedResponse<ListStockTransfersResponse>;

export type CreateStockTransferOutput = SuccessResponse<Contract.StockTransferDetailResponse>;

export type ListStockTransferInventoryTransactionsOutput =
  PaginatedResponse<Entity.InventoryTransactionRecordResponse>;

export type ReceiveStockTransferOutput = SuccessResponse<Contract.StockTransferDetailResponse>;

export type CancelStockTransferOutput = SuccessResponse<Contract.StockTransferDetailResponse>;

export type AddStockTransferItemOutput = SuccessResponse<Contract.StockTransferDetailResponse>;

export type CheckStockTransferOutput = SuccessResponse<Contract.StockCheckResponse>;

export type SendStockTransferOutput = SuccessResponse<Contract.StockTransferDetailResponse>;

export type GetStockTransferOutput = SuccessResponse<Contract.StockTransferDetailResponse>;

export type UpdateStockTransferOutput = SuccessResponse<Contract.StockTransferDetailResponse>;

export type UpdateStockTransferItemOutput = SuccessResponse<Contract.StockTransferDetailResponse>;

export type RemoveStockTransferItemOutput = SuccessResponse<Contract.StockTransferDetailResponse>;
