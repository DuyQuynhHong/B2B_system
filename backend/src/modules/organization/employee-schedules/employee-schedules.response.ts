import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  EmployeeScheduleRecordResponse as CreateEmployeeScheduleResponse,
  EmployeeScheduleRecordResponse as GetEmployeeScheduleResponse,
  EmployeeScheduleRecordResponse as ListEmployeeSchedulesResponse,
  EmployeeScheduleRecordResponse as UpdateEmployeeScheduleResponse,
} from '../../../common/responses/entities.response.js';

export { DeletedResponse as DeleteEmployeeScheduleResponse } from '../../../common/responses/operations.response.js';

export type ListEmployeeSchedulesOutput = PaginatedResponse<Entity.EmployeeScheduleRecordResponse>;

export type CreateEmployeeScheduleOutput = SuccessResponse<Entity.EmployeeScheduleRecordResponse>;

export type GetEmployeeScheduleOutput = SuccessResponse<Entity.EmployeeScheduleRecordResponse>;

export type UpdateEmployeeScheduleOutput = SuccessResponse<Entity.EmployeeScheduleRecordResponse>;

export type DeleteEmployeeScheduleOutput = SuccessResponse<Contract.DeletedResponse>;
