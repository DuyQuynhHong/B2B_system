import type { StreamableFile } from '@nestjs/common';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportStockTransfersResponse = StreamableFile;

export {
  InventoryTransactionRecordResponse as ListStockTransferInventoryTransactionsResponse,
  StockTransferRecordResponse as ListStockTransfersResponse,
} from '../../../common/responses/entities.response.js';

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

export type ListStockTransfersOutput = PaginatedResponse<Entity.StockTransferRecordResponse>;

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
