import type { StreamableFile } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { PromotionRecordResponse } from '../../../common/responses/entities.response.js';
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

export type GetPromotionOutput = SuccessResponse<GetPromotionResponse>;

export type UpdatePromotionOutput = SuccessResponse<Entity.PromotionRecordResponse>;

export class GetPromotionResponse extends PromotionRecordResponse {
  @ApiProperty({ type: [String] })
  branchNames!: string[];

  @ApiProperty({ type: [String] })
  targetNames!: string[];
}

export class PromotionUsageResponse {
  @ApiProperty({ format: 'uuid' })
  orderId!: string;

  @ApiProperty()
  orderCode!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  usedAt!: Date;

  @ApiProperty({ type: 'string', nullable: true })
  customerName!: string | null;

  @ApiProperty()
  branchName!: string;

  @ApiProperty()
  totalAmount!: string;

  @ApiProperty()
  currency!: string;
}
