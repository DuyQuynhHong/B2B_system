import { ApiProperty } from '@nestjs/swagger';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  HolidayRecordResponse as CreateHolidayResponse,
  HolidayRecordResponse as GetHolidayResponse,
  HolidayRecordResponse as ListHolidaysResponse,
  HolidayRecordResponse as UpdateHolidayResponse,
} from '../../../common/responses/entities.response.js';

export { DeletedResponse as DeleteHolidayResponse } from '../../../common/responses/operations.response.js';

export type ListHolidaysOutput = PaginatedResponse<Entity.HolidayRecordResponse>;

export type CreateHolidayOutput = SuccessResponse<Entity.HolidayRecordResponse>;

export type GetHolidayOutput = SuccessResponse<Entity.HolidayRecordResponse>;

export type UpdateHolidayOutput = SuccessResponse<Entity.HolidayRecordResponse>;

export type DeleteHolidayOutput = SuccessResponse<Contract.DeletedResponse>;

export class SyncVietnamHolidaysResponse {
  @ApiProperty({ type: 'integer' })
  year!: number;

  @ApiProperty({ type: 'integer' })
  added!: number;
}
