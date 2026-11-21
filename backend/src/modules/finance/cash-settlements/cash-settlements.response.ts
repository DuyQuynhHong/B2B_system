import type { StreamableFile } from '@nestjs/common';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  CashSettlementRecordResponse as CloseSettlementResponse,
  CashSettlementRecordResponse as CreateSettlementResponse,
  CashSettlementRecordResponse as GetSettlementResponse,
  CashSettlementRecordResponse as GetTodaySettlementsResponse,
  CashSettlementRecordResponse as ListSettlementsResponse,
} from '../../../common/responses/entities.response.js';

export { SettlementPreviewResponse as PreviewSettlementResponse } from '../../../common/responses/operations.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportSettlementsResponse = StreamableFile;

export type PreviewSettlementOutput = SuccessResponse<Contract.SettlementPreviewResponse>;

export type ExportSettlementsOutput = ExportSettlementsResponse;

export type GetTodaySettlementsOutput = SuccessResponse<Entity.CashSettlementRecordResponse[]>;

export type ListSettlementsOutput = PaginatedResponse<Entity.CashSettlementRecordResponse>;

export type CreateSettlementOutput = SuccessResponse<Entity.CashSettlementRecordResponse>;

export type CloseSettlementOutput = SuccessResponse<Entity.CashSettlementRecordResponse>;

export type GetSettlementOutput = SuccessResponse<Entity.CashSettlementRecordResponse>;
