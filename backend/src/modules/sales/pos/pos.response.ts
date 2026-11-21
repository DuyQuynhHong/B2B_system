import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  OrderRecordResponse as ListPosDraftsResponse,
  ProductRecordResponse as SearchPosProductsResponse,
} from '../../../common/responses/entities.response.js';

export {
  OrderDetailResponse as AddPosItemResponse,
  OrderDetailResponse as ApplyPosPromotionResponse,
  OrderDetailResponse as CalculatePosOrderResponse,
  OrderDetailResponse as CancelPosOrderResponse,
  OrderDetailResponse as ChangePosLocationResponse,
  OrderDetailResponse as CreatePosOrderResponse,
  PosContextResponse as GetPosContextResponse,
  OrderDetailResponse as GetPosOrderResponse,
  OrderDetailResponse as PayPosOrderResponse,
  OrderDetailResponse as RemovePosItemResponse,
  OrderDetailResponse as RemovePosPromotionResponse,
  OrderDetailResponse as SetPosCustomerResponse,
  OrderDetailResponse as SetPosDiscountResponse,
  OrderDetailResponse as UpdatePosItemResponse,
} from '../../../common/responses/operations.response.js';

export type SearchPosProductsOutput = PaginatedResponse<Entity.ProductRecordResponse>;

export type ListPosDraftsOutput = PaginatedResponse<Entity.OrderRecordResponse>;

export type GetPosContextOutput = SuccessResponse<Contract.PosContextResponse>;

export type CreatePosOrderOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type ApplyPosPromotionOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type RemovePosPromotionOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type CalculatePosOrderOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type ChangePosLocationOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type SetPosCustomerOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type SetPosDiscountOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type CancelPosOrderOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type AddPosItemOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type PayPosOrderOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type GetPosOrderOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type UpdatePosItemOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type RemovePosItemOutput = SuccessResponse<Contract.OrderDetailResponse>;
