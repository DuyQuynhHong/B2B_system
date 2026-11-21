import type { StreamableFile } from '@nestjs/common';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportBrandsResponse = StreamableFile;

export {
  BrandRecordResponse as CreateBrandResponse,
  BrandRecordResponse as GetBrandResponse,
  BrandRecordResponse as ListBrandsResponse,
  BrandRecordResponse as UpdateBrandResponse,
  BrandRecordResponse as UpdateBrandStatusResponse,
} from '../../../common/responses/entities.response.js';

export type ExportBrandsOutput = ExportBrandsResponse;

export type ListBrandsOutput = PaginatedResponse<Entity.BrandRecordResponse>;

export type CreateBrandOutput = SuccessResponse<Entity.BrandRecordResponse>;

export type UpdateBrandStatusOutput = SuccessResponse<Entity.BrandRecordResponse>;

export type GetBrandOutput = SuccessResponse<Entity.BrandRecordResponse>;

export type UpdateBrandOutput = SuccessResponse<Entity.BrandRecordResponse>;
