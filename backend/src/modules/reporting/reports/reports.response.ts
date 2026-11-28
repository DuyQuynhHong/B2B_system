import { ApiProperty } from '@nestjs/swagger';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export { InventoryTransactionRecordResponse as GetInventoryMovementsReportResponse } from '../../../common/responses/entities.response.js';

export {
  BranchPerformanceResponse as GetBranchesReportResponse,
  CashflowReportResponse as GetCashflowReportResponse,
  ValueGroupResponse as GetCustomersReportResponse,
  ValueGroupResponse as GetEmployeesReportResponse,
  InventoryValuationResponse as GetInventoryReportResponse,
  ProductPerformanceResponse as GetProductsReportResponse,
  SalesSummaryResponse as GetProfitReportResponse,
  PurchasesReportResponse as GetPurchasesReportResponse,
  SalesReportResponse as GetSalesReportResponse,
} from '../../../common/responses/operations.response.js';

export type GetInventoryMovementsReportOutput =
  PaginatedResponse<Entity.InventoryTransactionRecordResponse>;

export type GetInventoryReportOutput = SuccessResponse<Contract.InventoryValuationResponse>;

export type GetPurchasesReportOutput = SuccessResponse<Contract.PurchasesReportResponse>;

export type GetCustomersReportOutput = SuccessResponse<Contract.ValueGroupResponse[]>;

export type GetEmployeesReportOutput = SuccessResponse<Contract.ValueGroupResponse[]>;

export type GetProductsReportOutput = SuccessResponse<Contract.ProductPerformanceResponse[]>;

export type GetCashflowReportOutput = SuccessResponse<Contract.CashflowReportResponse>;

export type GetBranchesReportOutput = SuccessResponse<Contract.BranchPerformanceResponse[]>;

export type GetProfitReportOutput = SuccessResponse<Contract.SalesSummaryResponse>;

export type GetSalesReportOutput = SuccessResponse<Contract.SalesReportResponse>;

export class OrderStatusReportRow {
  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: Number })
  count!: number;

  @ApiProperty({ type: String })
  amount!: string;
}

export class ProductRevenueReportRow {
  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  quantity!: string;

  @ApiProperty()
  revenue!: string;
}
