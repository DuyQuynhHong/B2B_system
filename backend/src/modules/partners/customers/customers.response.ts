import { ApiProperty, PickType } from '@nestjs/swagger';
import {
  OrderItemRecordResponse,
  OrderRecordResponse,
} from '../../../common/responses/entities.response.js';
import type { StreamableFile } from '@nestjs/common';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  CustomerRecordResponse as CreateCustomerResponse,
  CustomerRecordResponse as GetCustomerResponse,
  SaleReturnRecordResponse as ListCustomerReturnsResponse,
  CustomerRecordResponse as ListCustomersResponse,
  CustomerRecordResponse as UpdateCustomerResponse,
  CustomerRecordResponse as UpdateCustomerStatusResponse,
} from '../../../common/responses/entities.response.js';

export {
  ResourceSummaryResponse as GetCustomerSummaryResponse,
  ImportCustomersResultResponse as ImportCustomersResponse,
} from '../../../common/responses/operations.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportCustomersResponse = StreamableFile;

export type ImportCustomersOutput = SuccessResponse<Contract.ImportCustomersResultResponse>;

export type ExportCustomersOutput = ExportCustomersResponse;

export type ListCustomersOutput = PaginatedResponse<Entity.CustomerRecordResponse>;

export type CreateCustomerOutput = SuccessResponse<Entity.CustomerRecordResponse>;

export type ListCustomerReturnsOutput = PaginatedResponse<Entity.SaleReturnRecordResponse>;

export type GetCustomerSummaryOutput = SuccessResponse<Contract.ResourceSummaryResponse>;

export type UpdateCustomerStatusOutput = SuccessResponse<Entity.CustomerRecordResponse>;

export class CustomerOrderItemResponse extends PickType(OrderItemRecordResponse, [
  'id',
  'itemName',
  'quantity',
] as const) {}

export class ListCustomerOrdersResponse extends OrderRecordResponse {
  @ApiProperty({ type: 'string', nullable: true })
  branchName!: string | null;

  @ApiProperty({ type: () => CustomerOrderItemResponse, isArray: true })
  items!: CustomerOrderItemResponse[];

  @ApiProperty({ type: 'string', isArray: true })
  paymentMethods!: string[];
}

export type ListCustomerOrdersOutput = PaginatedResponse<ListCustomerOrdersResponse>;

export type GetCustomerOutput = SuccessResponse<Entity.CustomerRecordResponse>;

export type UpdateCustomerOutput = SuccessResponse<Entity.CustomerRecordResponse>;
