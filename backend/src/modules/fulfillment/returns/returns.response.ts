import type { StreamableFile } from '@nestjs/common';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportReturnsResponse = StreamableFile;

export {
  InventoryTransactionRecordResponse as ListReturnInventoryTransactionsResponse,
  SaleReturnRecordResponse as ListReturnsResponse,
  SaleReturnRecordResponse as UpdateReturnResponse,
} from '../../../common/responses/entities.response.js';

export {
  ReturnDetailResponse as AddReturnItemResponse,
  ReturnDetailResponse as CancelReturnResponse,
  ReturnDetailResponse as CompleteReturnResponse,
  ReturnDetailResponse as ConfirmReturnResponse,
  ReturnDetailResponse as CreateReturnResponse,
  ReturnDetailResponse as GetReturnResponse,
  ReturnDetailResponse as ReceiveReturnResponse,
  ReturnDetailResponse as RefundReturnResponse,
  ReturnDetailResponse as RemoveReturnItemResponse,
  ReturnDetailResponse as UpdateReturnItemResponse,
} from '../../../common/responses/operations.response.js';

export type ExportReturnsOutput = ExportReturnsResponse;

export type ListReturnsOutput = PaginatedResponse<Entity.SaleReturnRecordResponse>;

export type CreateReturnOutput = SuccessResponse<Contract.ReturnDetailResponse>;

export type ListReturnInventoryTransactionsOutput =
  PaginatedResponse<Entity.InventoryTransactionRecordResponse>;

export type CompleteReturnOutput = SuccessResponse<Contract.ReturnDetailResponse>;

export type ConfirmReturnOutput = SuccessResponse<Contract.ReturnDetailResponse>;

export type ReceiveReturnOutput = SuccessResponse<Contract.ReturnDetailResponse>;

export type RefundReturnOutput = SuccessResponse<Contract.ReturnDetailResponse>;

export type CancelReturnOutput = SuccessResponse<Contract.ReturnDetailResponse>;

export type AddReturnItemOutput = SuccessResponse<Contract.ReturnDetailResponse>;

export type GetReturnOutput = SuccessResponse<Contract.ReturnDetailResponse>;

export type UpdateReturnOutput = SuccessResponse<Entity.SaleReturnRecordResponse>;

export type UpdateReturnItemOutput = SuccessResponse<Contract.ReturnDetailResponse>;

export type RemoveReturnItemOutput = SuccessResponse<Contract.ReturnDetailResponse>;
