import type { StreamableFile } from '@nestjs/common';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportCategoriesResponse = StreamableFile;

export {
  ProductCategoryRecordResponse as CreateCategoryResponse,
  ProductCategoryRecordResponse as GetCategoryResponse,
  ProductCategoryRecordResponse as ListCategoriesResponse,
  ProductCategoryRecordResponse as UpdateCategoryResponse,
  ProductCategoryRecordResponse as UpdateCategoryStatusResponse,
} from '../../../common/responses/entities.response.js';

export type ExportCategoriesOutput = ExportCategoriesResponse;

export type ListCategoriesOutput = PaginatedResponse<Entity.ProductCategoryRecordResponse>;

export type CreateCategoryOutput = SuccessResponse<Entity.ProductCategoryRecordResponse>;

export type UpdateCategoryStatusOutput = SuccessResponse<Entity.ProductCategoryRecordResponse>;

export type GetCategoryOutput = SuccessResponse<Entity.ProductCategoryRecordResponse>;

export type UpdateCategoryOutput = SuccessResponse<Entity.ProductCategoryRecordResponse>;
