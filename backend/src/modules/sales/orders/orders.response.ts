import type { StreamableFile } from '@nestjs/common';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportOrdersResponse = StreamableFile;

export {
  DeliveryRecordResponse as GetOrderDeliveryResponse,
  InvoiceRecordResponse as GetOrderInvoiceResponse,
  InventoryTransactionRecordResponse as ListOrderInventoryTransactionsResponse,
  PaymentRecordResponse as ListOrderPaymentsResponse,
  SaleReturnRecordResponse as ListOrderReturnsResponse,
  OrderRecordResponse as ListOrdersResponse,
} from '../../../common/responses/entities.response.js';

export {
  OrderDetailResponse as CancelOrderResponse,
  OrderDetailResponse as CompleteOrderResponse,
  OrderDetailResponse as ConfirmOrderResponse,
  OrderDetailResponse as CreateOrderResponse,
  OrderDetailResponse as GetOrderResponse,
  OrderDetailResponse as MarkReadyToDeliverResponse,
  OrderDetailResponse as StartPackingResponse,
  OrderDetailResponse as UpdateOrderResponse,
} from '../../../common/responses/operations.response.js';

export type ExportOrdersOutput = ExportOrdersResponse;

export type ListOrdersOutput = PaginatedResponse<Entity.OrderRecordResponse>;

export type CreateOrderOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type ListOrderInventoryTransactionsOutput =
  PaginatedResponse<Entity.InventoryTransactionRecordResponse>;

export type MarkReadyToDeliverOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type StartPackingOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type CompleteOrderOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type ListOrderPaymentsOutput = PaginatedResponse<Entity.PaymentRecordResponse>;

export type GetOrderDeliveryOutput = SuccessResponse<Entity.DeliveryRecordResponse | null>;

export type ConfirmOrderOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type ListOrderReturnsOutput = PaginatedResponse<Entity.SaleReturnRecordResponse>;

export type GetOrderInvoiceOutput = SuccessResponse<Entity.InvoiceRecordResponse | null>;

export type CancelOrderOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type GetOrderOutput = SuccessResponse<Contract.OrderDetailResponse>;

export type UpdateOrderOutput = SuccessResponse<Contract.OrderDetailResponse>;
