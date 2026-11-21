import type { StreamableFile } from '@nestjs/common';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  PromotionRecordResponse as ActivatePromotionResponse,
  PromotionRecordResponse as CreatePromotionResponse,
  PromotionRecordResponse as DeactivatePromotionResponse,
  PromotionRecordResponse as GetPromotionResponse,
  PromotionRecordResponse as ListAvailablePromotionsResponse,
  PromotionRecordResponse as ListPromotionsResponse,
  PromotionRecordResponse as UpdatePromotionResponse,
} from '../../../common/responses/entities.response.js';

export { PromotionCalculationResponse as CalculatePromotionResponse } from '../../../common/responses/operations.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportPromotionsResponse = StreamableFile;

export type ListAvailablePromotionsOutput = PaginatedResponse<Entity.PromotionRecordResponse>;

export type CalculatePromotionOutput = SuccessResponse<Contract.PromotionCalculationResponse>;

export type ExportPromotionsOutput = ExportPromotionsResponse;

export type ListPromotionsOutput = PaginatedResponse<Entity.PromotionRecordResponse>;

export type CreatePromotionOutput = SuccessResponse<Entity.PromotionRecordResponse>;

export type DeactivatePromotionOutput = SuccessResponse<Entity.PromotionRecordResponse>;

export type ActivatePromotionOutput = SuccessResponse<Entity.PromotionRecordResponse>;

export type GetPromotionOutput = SuccessResponse<Entity.PromotionRecordResponse>;

export type UpdatePromotionOutput = SuccessResponse<Entity.PromotionRecordResponse>;
