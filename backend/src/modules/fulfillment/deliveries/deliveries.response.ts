import type { StreamableFile } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import { DeliveryRecordResponse } from '../../../common/responses/entities.response.js';

export class DeliveryShipperResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  fullName!: string;
}

export class ListDeliveriesResponse extends DeliveryRecordResponse {
  @ApiProperty({ type: String, nullable: true })
  shipperName!: string | null;
}

export class ListMyDeliveriesResponse extends DeliveryRecordResponse {
  @ApiProperty()
  orderCode!: string;

  @ApiProperty()
  orderStatus!: string;

  @ApiProperty()
  amountDue!: string;
}

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportDeliveriesResponse = StreamableFile;

export {
  DeliveryRecordResponse as AssignDeliveryResponse,
  DeliveryRecordResponse as CancelDeliveryResponse,
  DeliveryRecordResponse as CompleteDeliveryResponse,
  DeliveryRecordResponse as CreateDeliveryResponse,
  DeliveryRecordResponse as FailDeliveryResponse,
  DeliveryRecordResponse as GetDeliveryResponse,
  DeliveryRecordResponse as StartDeliveryResponse,
  DeliveryRecordResponse as UnassignDeliveryResponse,
  DeliveryRecordResponse as UpdateDeliveryResponse,
} from '../../../common/responses/entities.response.js';

export type ExportDeliveriesOutput = ExportDeliveriesResponse;

export type ListMyDeliveriesOutput = PaginatedResponse<ListMyDeliveriesResponse>;

export type ListDeliveriesOutput = PaginatedResponse<ListDeliveriesResponse>;

export type CreateDeliveryOutput = SuccessResponse<Entity.DeliveryRecordResponse>;

export type UnassignDeliveryOutput = SuccessResponse<Entity.DeliveryRecordResponse>;

export type CompleteDeliveryOutput = SuccessResponse<Entity.DeliveryRecordResponse>;

export type AssignDeliveryOutput = SuccessResponse<Entity.DeliveryRecordResponse>;

export type CancelDeliveryOutput = SuccessResponse<Entity.DeliveryRecordResponse>;

export type StartDeliveryOutput = SuccessResponse<Entity.DeliveryRecordResponse>;

export type FailDeliveryOutput = SuccessResponse<Entity.DeliveryRecordResponse>;

export type GetDeliveryOutput = SuccessResponse<Entity.DeliveryRecordResponse>;

export type UpdateDeliveryOutput = SuccessResponse<Entity.DeliveryRecordResponse>;
