import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  WarehouseRecordResponse as CreateWarehouseResponse,
  WarehouseRecordResponse as GetWarehouseResponse,
  WarehouseRecordResponse as ListBranchWarehousesResponse,
  InventoryRecordResponse as ListWarehouseInventoryResponse,
  WarehouseRecordResponse as ListWarehousesResponse,
  WarehouseRecordResponse as MoveWarehouseToBranchResponse,
  WarehouseRecordResponse as UpdateWarehouseResponse,
  WarehouseRecordResponse as UpdateWarehouseStatusResponse,
} from '../../../common/responses/entities.response.js';

export { ResourceSummaryResponse as GetWarehouseSummaryResponse } from '../../../common/responses/operations.response.js';

export type ListWarehousesOutput = PaginatedResponse<Entity.WarehouseRecordResponse>;

export type CreateWarehouseOutput = SuccessResponse<Entity.WarehouseRecordResponse>;

export type ListBranchWarehousesOutput = PaginatedResponse<Entity.WarehouseRecordResponse>;

export type ListWarehouseInventoryOutput = PaginatedResponse<Entity.InventoryRecordResponse>;

export type GetWarehouseSummaryOutput = SuccessResponse<Contract.ResourceSummaryResponse>;

export type UpdateWarehouseStatusOutput = SuccessResponse<Entity.WarehouseRecordResponse>;

export type MoveWarehouseToBranchOutput = SuccessResponse<Entity.WarehouseRecordResponse>;

export type GetWarehouseOutput = SuccessResponse<Entity.WarehouseRecordResponse>;

export type UpdateWarehouseOutput = SuccessResponse<Entity.WarehouseRecordResponse>;
