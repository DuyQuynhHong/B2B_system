import type { StreamableFile } from '@nestjs/common';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportSuppliersResponse = StreamableFile;

export {
  SupplierRecordResponse as CreateSupplierResponse,
  SupplierRecordResponse as GetSupplierResponse,
  PurchaseRecordResponse as ListSupplierPurchasesResponse,
  SupplierRecordResponse as ListSuppliersResponse,
  SupplierRecordResponse as UpdateSupplierResponse,
  SupplierRecordResponse as UpdateSupplierStatusResponse,
} from '../../../common/responses/entities.response.js';

export { ResourceSummaryResponse as GetSupplierSummaryResponse } from '../../../common/responses/operations.response.js';

export type ExportSuppliersOutput = ExportSuppliersResponse;

export type ListSuppliersOutput = PaginatedResponse<Entity.SupplierRecordResponse>;

export type CreateSupplierOutput = SuccessResponse<Entity.SupplierRecordResponse>;

export type ListSupplierPurchasesOutput = PaginatedResponse<Entity.PurchaseRecordResponse>;

export type GetSupplierSummaryOutput = SuccessResponse<Contract.ResourceSummaryResponse>;

export type UpdateSupplierStatusOutput = SuccessResponse<Entity.SupplierRecordResponse>;

export type GetSupplierOutput = SuccessResponse<Entity.SupplierRecordResponse>;

export type UpdateSupplierOutput = SuccessResponse<Entity.SupplierRecordResponse>;
