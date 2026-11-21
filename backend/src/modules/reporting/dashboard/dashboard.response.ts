import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export { OrderRecordResponse as ListRecentOrdersResponse } from '../../../common/responses/entities.response.js';

export {
  BranchPerformanceResponse as GetBranchPerformanceResponse,
  SalesSummaryResponse as GetDashboardOverviewResponse,
  InventoryAlertsResponse as GetInventoryAlertsResponse,
  OrderStatusCountResponse as GetOrderStatusChartResponse,
  ProductPerformanceResponse as GetProductPerformanceResponse,
  RevenueDayResponse as GetRevenueChartResponse,
} from '../../../common/responses/operations.response.js';

export type GetBranchPerformanceOutput = SuccessResponse<Contract.BranchPerformanceResponse[]>;

export type GetInventoryAlertsOutput = SuccessResponse<Contract.InventoryAlertsResponse>;

export type ListRecentOrdersOutput = PaginatedResponse<Entity.OrderRecordResponse>;

export type GetOrderStatusChartOutput = SuccessResponse<Contract.OrderStatusCountResponse[]>;

export type GetDashboardOverviewOutput = SuccessResponse<Contract.SalesSummaryResponse>;

export type GetProductPerformanceOutput = SuccessResponse<Contract.ProductPerformanceResponse[]>;

export type GetRevenueChartOutput = SuccessResponse<Contract.RevenueDayResponse[]>;
