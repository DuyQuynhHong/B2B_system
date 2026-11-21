import type { StreamableFile } from '@nestjs/common';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  InventoryTransactionRecordResponse as GetInventoryTransactionResponse,
  InventoryTransactionRecordResponse as GetProductStockCardResponse,
  InventoryRecordResponse as ListInventoryResponse,
  InventoryTransactionRecordResponse as ListInventoryTransactionsResponse,
  InventoryRecordResponse as ListLowStockResponse,
  InventoryRecordResponse as ListOutOfStockResponse,
} from '../../../common/responses/entities.response.js';

export {
  WarehouseStockCheckResponse as CheckAvailabilityResponse,
  WarehouseProductStockResponse as GetWarehouseProductStockResponse,
} from '../../../common/responses/operations.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportInventoryResponse = StreamableFile;

export type CheckAvailabilityOutput = SuccessResponse<Contract.WarehouseStockCheckResponse>;

export type ListOutOfStockOutput = PaginatedResponse<Entity.InventoryRecordResponse>;

export type ListInventoryTransactionsOutput =
  PaginatedResponse<Entity.InventoryTransactionRecordResponse>;

export type ListLowStockOutput = PaginatedResponse<Entity.InventoryRecordResponse>;

export type ExportInventoryOutput = ExportInventoryResponse;

export type ListInventoryOutput = PaginatedResponse<Entity.InventoryRecordResponse>;

export type GetProductStockCardOutput =
  PaginatedResponse<Entity.InventoryTransactionRecordResponse>;

export type GetInventoryTransactionOutput =
  SuccessResponse<Entity.InventoryTransactionRecordResponse>;

export type GetWarehouseProductStockOutput =
  SuccessResponse<Contract.WarehouseProductStockResponse>;
