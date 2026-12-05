import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ProductRecordResponse,
  PromotionRecordResponse,
} from '../../../common/responses/entities.response.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';
import { OrderDetailResponse } from '../../../common/responses/operations.response.js';

export { OrderRecordResponse as ListPosDraftsResponse } from '../../../common/responses/entities.response.js';

export class SearchPosProductsResponse extends ProductRecordResponse {
  @ApiPropertyOptional({ type: 'string' })
  availableQuantity?: string;

  @ApiPropertyOptional({ type: 'string' })
  branchQuantity?: string;

  @ApiPropertyOptional({ type: 'string' })
  centralQuantity?: string;

  @ApiPropertyOptional({ type: 'string' })
  totalQuantity?: string;
}

class PosReceiptStoreResponse {
  @ApiProperty()
  businessName!: string;

  @ApiProperty()
  branchName!: string;

  @ApiProperty({ type: 'string', nullable: true })
  address!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  phone!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  taxCode!: string | null;
}

class PosReceiptTaxResponse {
  @ApiProperty()
  rate!: string;

  @ApiProperty()
  base!: string;

  @ApiProperty()
  tax!: string;
}

export class CheckoutPosOrderResponse extends OrderDetailResponse {
  @ApiProperty({ enum: ['CASH', 'BANK_TRANSFER'] })
  paymentMethod!: 'CASH' | 'BANK_TRANSFER';

  @ApiProperty({ type: 'string' })
  invoiceNo!: string;

  @ApiProperty({ type: 'string' })
  receivedAmount!: string;

  @ApiProperty({ type: 'string' })
  changeAmount!: string;

  @ApiProperty({ type: 'string', nullable: true })
  paymentReference!: string | null;

  @ApiProperty({ type: PosReceiptStoreResponse })
  store!: PosReceiptStoreResponse;

  @ApiProperty({ type: [PosReceiptTaxResponse] })
  taxes!: PosReceiptTaxResponse[];
}

export class PayosPosCheckoutResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  requestId!: string;

  @ApiProperty({ enum: ['PENDING', 'PAID', 'CANCELLED', 'REVIEW'] })
  status!: string;

  @ApiProperty({ type: 'string' })
  amount!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  expiresAt!: string;

  @ApiProperty({ type: 'string', nullable: true })
  qrCode!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  checkoutUrl!: string | null;

  @ApiProperty({ type: () => CheckoutPosOrderResponse, nullable: true })
  receipt!: CheckoutPosOrderResponse | null;
}

class PosVoucherResponse extends PromotionRecordResponse {
  @ApiProperty({ type: 'boolean' })
  branchSpecific!: boolean;

  @ApiProperty({ type: 'string', nullable: true })
  reason!: string | null;
}

export class PreviewPosVouchersResponse {
  @ApiProperty({ type: [PosVoucherResponse] })
  vouchers!: PosVoucherResponse[];

  @ApiProperty({ type: 'string' })
  discountAmount!: string;

  @ApiProperty({ type: 'string' })
  taxAmount!: string;

  @ApiProperty({ type: 'string' })
  totalAmount!: string;

  @ApiProperty({ type: 'string', nullable: true })
  selectionError!: string | null;
}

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

export type SearchPosProductsOutput = PaginatedResponse<SearchPosProductsResponse>;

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
