import type { StreamableFile } from '@nestjs/common';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportPurchasesResponse = StreamableFile;

export {
  InventoryTransactionRecordResponse as ListPurchaseInventoryTransactionsResponse,
  PurchaseRecordResponse as ListPurchasesResponse,
} from '../../../common/responses/entities.response.js';

export {
  PurchaseDetailResponse as AddPurchaseItemResponse,
  PurchaseDetailResponse as CalculatePurchaseResponse,
  PurchaseDetailResponse as CancelPurchaseResponse,
  PurchaseDetailResponse as CompletePurchaseResponse,
  PurchaseDetailResponse as ConfirmPurchaseResponse,
  PurchaseDetailResponse as CreatePurchaseResponse,
  PurchaseDetailResponse as GetPurchaseResponse,
  PurchaseDetailResponse as RemovePurchaseItemResponse,
  PurchaseDetailResponse as UpdatePurchaseItemResponse,
  PurchaseDetailResponse as UpdatePurchaseResponse,
} from '../../../common/responses/operations.response.js';

export type ExportPurchasesOutput = ExportPurchasesResponse;

export type ListPurchasesOutput = PaginatedResponse<Entity.PurchaseRecordResponse>;

export type CreatePurchaseOutput = SuccessResponse<Contract.PurchaseDetailResponse>;

export type ListPurchaseInventoryTransactionsOutput =
  PaginatedResponse<Entity.InventoryTransactionRecordResponse>;

export type CalculatePurchaseOutput = SuccessResponse<Contract.PurchaseDetailResponse>;

export type CompletePurchaseOutput = SuccessResponse<Contract.PurchaseDetailResponse>;

export type ConfirmPurchaseOutput = SuccessResponse<Contract.PurchaseDetailResponse>;

export type CancelPurchaseOutput = SuccessResponse<Contract.PurchaseDetailResponse>;

export type AddPurchaseItemOutput = SuccessResponse<Contract.PurchaseDetailResponse>;

export type GetPurchaseOutput = SuccessResponse<Contract.PurchaseDetailResponse>;

export type UpdatePurchaseOutput = SuccessResponse<Contract.PurchaseDetailResponse>;

export type UpdatePurchaseItemOutput = SuccessResponse<Contract.PurchaseDetailResponse>;

export type RemovePurchaseItemOutput = SuccessResponse<Contract.PurchaseDetailResponse>;
