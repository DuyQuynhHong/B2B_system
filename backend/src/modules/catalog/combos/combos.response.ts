import type { StreamableFile } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { ComboRecordResponse } from '../../../common/responses/entities.response.js';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportCombosResponse = StreamableFile;

export {
  ComboItemRecordResponse as AddComboItemResponse,
  ComboRecordResponse as CreateComboResponse,
  ComboItemRecordResponse as ReplaceComboItemsResponse,
  ComboItemRecordResponse as UpdateComboItemResponse,
  ComboRecordResponse as UpdateComboResponse,
  ComboRecordResponse as UpdateComboStatusResponse,
} from '../../../common/responses/entities.response.js';

export {
  ComboAvailabilityResponse as GetComboAvailabilityResponse,
  ComboDetailResponse as GetComboResponse,
  DeletedResponse as RemoveComboItemResponse,
} from '../../../common/responses/operations.response.js';

export type ExportCombosOutput = ExportCombosResponse;

export class ListCombosResponse extends ComboRecordResponse {
  @ApiProperty({ type: 'string' })
  stock!: string;

  @ApiProperty({ type: 'integer' })
  itemCount!: number;
}

export type ListCombosOutput = PaginatedResponse<ListCombosResponse>;

export type CreateComboOutput = SuccessResponse<Entity.ComboRecordResponse>;

export type GetComboAvailabilityOutput = SuccessResponse<Contract.ComboAvailabilityResponse>;

export type UpdateComboStatusOutput = SuccessResponse<Entity.ComboRecordResponse>;

export type ReplaceComboItemsOutput = SuccessResponse<Entity.ComboItemRecordResponse[]>;

export type AddComboItemOutput = SuccessResponse<Entity.ComboItemRecordResponse>;

export type GetComboOutput = SuccessResponse<Contract.ComboDetailResponse>;

export type UpdateComboOutput = SuccessResponse<Entity.ComboRecordResponse>;

export type UpdateComboItemOutput = SuccessResponse<Entity.ComboItemRecordResponse>;

export type RemoveComboItemOutput = SuccessResponse<Contract.DeletedResponse>;
