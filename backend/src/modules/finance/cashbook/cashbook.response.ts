import type { StreamableFile } from '@nestjs/common';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  CashbookEntryRecordResponse as CancelCashbookEntryResponse,
  CashbookEntryRecordResponse as CreateCashExpenseResponse,
  CashbookEntryRecordResponse as CreateCashIncomeResponse,
  CashbookEntryRecordResponse as GetCashbookEntryResponse,
  CashbookEntryRecordResponse as ListCashbookResponse,
  CashbookEntryRecordResponse as UpdateCashbookEntryResponse,
} from '../../../common/responses/entities.response.js';

export { CashSummaryResponse as GetCashbookSummaryResponse } from '../../../common/responses/operations.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportCashbookResponse = StreamableFile;

export type GetCashbookSummaryOutput = SuccessResponse<Contract.CashSummaryResponse>;

export type CreateCashExpenseOutput = SuccessResponse<Entity.CashbookEntryRecordResponse>;

export type CreateCashIncomeOutput = SuccessResponse<Entity.CashbookEntryRecordResponse>;

export type ExportCashbookOutput = ExportCashbookResponse;

export type ListCashbookOutput = PaginatedResponse<Entity.CashbookEntryRecordResponse>;

export type CancelCashbookEntryOutput = SuccessResponse<Entity.CashbookEntryRecordResponse>;

export type GetCashbookEntryOutput = SuccessResponse<Entity.CashbookEntryRecordResponse>;

export type UpdateCashbookEntryOutput = SuccessResponse<Entity.CashbookEntryRecordResponse>;
