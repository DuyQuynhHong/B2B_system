import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  SubscriptionRecordResponse as CancelSubscriptionResponse,
  SubscriptionRecordResponse as GetCurrentSubscriptionResponse,
  SubscriptionPaymentRecordResponse as GetSubscriptionPaymentResponse,
  SubscriptionPlanRecordResponse as GetSubscriptionPlanResponse,
  SubscriptionRecordResponse as GetSubscriptionResponse,
  SubscriptionPaymentRecordResponse as ListSubscriptionPaymentsResponse,
  SubscriptionPlanRecordResponse as ListSubscriptionPlansResponse,
  SubscriptionRecordResponse as ListSubscriptionsResponse,
} from '../../../common/responses/entities.response.js';

export {
  SubscriptionPurchaseResponse as RenewSubscriptionResponse,
  SubscriptionPurchaseResponse as SubscribeResponse,
} from '../../../common/responses/operations.response.js';

export type GetCurrentSubscriptionOutput =
  SuccessResponse<Entity.SubscriptionRecordResponse | null>;

export type ListSubscriptionPlansOutput = PaginatedResponse<Entity.SubscriptionPlanRecordResponse>;

export type ListSubscriptionsOutput = PaginatedResponse<Entity.SubscriptionRecordResponse>;

export type SubscribeOutput = SuccessResponse<Contract.SubscriptionPurchaseResponse>;

export type ListSubscriptionPaymentsOutput =
  PaginatedResponse<Entity.SubscriptionPaymentRecordResponse>;

export type GetSubscriptionPaymentOutput =
  SuccessResponse<Entity.SubscriptionPaymentRecordResponse>;

export type CancelSubscriptionOutput = SuccessResponse<Entity.SubscriptionRecordResponse>;

export type RenewSubscriptionOutput = SuccessResponse<Contract.SubscriptionPurchaseResponse>;

export type GetSubscriptionPlanOutput = SuccessResponse<Entity.SubscriptionPlanRecordResponse>;

export type GetSubscriptionOutput = SuccessResponse<Entity.SubscriptionRecordResponse>;
