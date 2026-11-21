import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  SubscriptionPlanRecordResponse as CreatePlatformSubscriptionPlanResponse,
  BusinessRecordResponse as GetPlatformBusinessResponse,
  BusinessRecordResponse as ListPlatformBusinessesResponse,
  SubscriptionPlanRecordResponse as ListPlatformSubscriptionPlansResponse,
  SubscriptionPaymentRecordResponse as RejectSubscriptionPaymentResponse,
  BusinessRecordResponse as UpdatePlatformBusinessStatusResponse,
  SubscriptionPlanRecordResponse as UpdatePlatformSubscriptionPlanResponse,
  SubscriptionPlanRecordResponse as UpdatePlatformSubscriptionPlanStatusResponse,
} from '../../../common/responses/entities.response.js';

export { SubscriptionConfirmationResponse as ConfirmSubscriptionPaymentResponse } from '../../../common/responses/operations.response.js';

export type ListPlatformSubscriptionPlansOutput =
  PaginatedResponse<Entity.SubscriptionPlanRecordResponse>;

export type CreatePlatformSubscriptionPlanOutput =
  SuccessResponse<Entity.SubscriptionPlanRecordResponse>;

export type ListPlatformBusinessesOutput = PaginatedResponse<Entity.BusinessRecordResponse>;

export type ConfirmSubscriptionPaymentOutput =
  SuccessResponse<Contract.SubscriptionConfirmationResponse>;

export type RejectSubscriptionPaymentOutput =
  SuccessResponse<Entity.SubscriptionPaymentRecordResponse>;

export type UpdatePlatformSubscriptionPlanStatusOutput =
  SuccessResponse<Entity.SubscriptionPlanRecordResponse>;

export type UpdatePlatformSubscriptionPlanOutput =
  SuccessResponse<Entity.SubscriptionPlanRecordResponse>;

export type UpdatePlatformBusinessStatusOutput = SuccessResponse<Entity.BusinessRecordResponse>;

export type GetPlatformBusinessOutput = SuccessResponse<Entity.BusinessRecordResponse>;
