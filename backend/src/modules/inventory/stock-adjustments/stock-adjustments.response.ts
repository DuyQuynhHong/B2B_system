import type { StreamableFile } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportStockAdjustmentsResponse = StreamableFile;

export {
  InventoryTransactionRecordResponse as ListStockAdjustmentInventoryTransactionsResponse,
  StockAdjustmentRecordResponse as ListStockAdjustmentsResponse,
} from '../../../common/responses/entities.response.js';

export {
  StockAdjustmentDetailResponse as AddStockAdjustmentItemResponse,
  StockAdjustmentDetailResponse as CancelStockAdjustmentResponse,
  StockAdjustmentDetailResponse as ConfirmStockAdjustmentResponse,
  StockAdjustmentDetailResponse as CreateStockAdjustmentResponse,
  StockAdjustmentDetailResponse as GetStockAdjustmentResponse,
  StockAdjustmentDetailResponse as PostStockAdjustmentResponse,
  StockAdjustmentDetailResponse as RemoveStockAdjustmentItemResponse,
  StockAdjustmentDetailResponse as UpdateStockAdjustmentItemResponse,
  StockAdjustmentDetailResponse as UpdateStockAdjustmentResponse,
} from '../../../common/responses/operations.response.js';

export type ExportStockAdjustmentsOutput = ExportStockAdjustmentsResponse;

export type ListStockAdjustmentsOutput = PaginatedResponse<Entity.StockAdjustmentRecordResponse>;

export type CreateStockAdjustmentOutput = SuccessResponse<Contract.StockAdjustmentDetailResponse>;

export type ListStockAdjustmentInventoryTransactionsOutput =
  PaginatedResponse<Entity.InventoryTransactionRecordResponse>;

export type ConfirmStockAdjustmentOutput = SuccessResponse<Contract.StockAdjustmentDetailResponse>;

export type CancelStockAdjustmentOutput = SuccessResponse<Contract.StockAdjustmentDetailResponse>;

export type AddStockAdjustmentItemOutput = SuccessResponse<Contract.StockAdjustmentDetailResponse>;

export type PostStockAdjustmentOutput = SuccessResponse<Contract.StockAdjustmentDetailResponse>;

export type GetStockAdjustmentOutput = SuccessResponse<Contract.StockAdjustmentDetailResponse>;

export type UpdateStockAdjustmentOutput = SuccessResponse<Contract.StockAdjustmentDetailResponse>;

export type UpdateStockAdjustmentItemOutput =
  SuccessResponse<Contract.StockAdjustmentDetailResponse>;

export type RemoveStockAdjustmentItemOutput =
  SuccessResponse<Contract.StockAdjustmentDetailResponse>;

export class StockAdjustmentLocationResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ enum: ['warehouse', 'branch'] })
  type!: 'warehouse' | 'branch';
}
