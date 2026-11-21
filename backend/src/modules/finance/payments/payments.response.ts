import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  PaymentRecordResponse as AddOrderPaymentResponse,
  PaymentRecordResponse as CancelPaymentResponse,
  PaymentRecordResponse as GetPaymentResponse,
  PaymentRecordResponse as ListPaymentsResponse,
} from '../../../common/responses/entities.response.js';

export { PaymentSummaryResponse as GetPaymentSummaryResponse } from '../../../common/responses/operations.response.js';

export type GetPaymentSummaryOutput = SuccessResponse<Contract.PaymentSummaryResponse>;

export type ListPaymentsOutput = PaginatedResponse<Entity.PaymentRecordResponse>;

export type AddOrderPaymentOutput = SuccessResponse<Entity.PaymentRecordResponse>;

export type CancelPaymentOutput = SuccessResponse<Entity.PaymentRecordResponse>;

export type GetPaymentOutput = SuccessResponse<Entity.PaymentRecordResponse>;
