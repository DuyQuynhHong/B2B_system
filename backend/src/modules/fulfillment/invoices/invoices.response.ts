import type { StreamableFile } from '@nestjs/common';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type ExportInvoicesResponse = StreamableFile;

export {
  InvoiceRecordResponse as CancelInvoiceResponse,
  InvoiceRecordResponse as CreateOrderInvoiceResponse,
  InvoiceRecordResponse as GetInvoiceResponse,
  InvoiceRecordResponse as IssueInvoiceResponse,
  InvoiceRecordResponse as ListInvoicesResponse,
} from '../../../common/responses/entities.response.js';

// Raw file body; not wrapped by ApiResponseInterceptor.
export type PrintInvoiceResponse = StreamableFile;

export type ExportInvoicesOutput = ExportInvoicesResponse;

export type ListInvoicesOutput = PaginatedResponse<Entity.InvoiceRecordResponse>;

export type CreateOrderInvoiceOutput = SuccessResponse<Entity.InvoiceRecordResponse>;

export type CancelInvoiceOutput = SuccessResponse<Entity.InvoiceRecordResponse>;

export type IssueInvoiceOutput = SuccessResponse<Entity.InvoiceRecordResponse>;

export type PrintInvoiceOutput = PrintInvoiceResponse;

export type GetInvoiceOutput = SuccessResponse<Entity.InvoiceRecordResponse>;
