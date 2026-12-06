import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import * as Entity from './entities.response.js';

export class DeletedResponse {
  @ApiProperty({ type: 'boolean' })
  deleted!: boolean;
}

export class PasswordResetResultResponse {
  @ApiProperty({ type: 'boolean' })
  passwordChanged!: boolean;
}

export class OrderLineResponse extends Entity.OrderItemRecordResponse {
  @ApiPropertyOptional({ type: 'string', nullable: true })
  warehouseName?: string | null;

  @ApiProperty({ isArray: true, type: () => Entity.OrderItemComponentRecordResponse })
  orderItemComponents!: Entity.OrderItemComponentRecordResponse[];
}

class OrderHistoryResponse {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  at!: string;

  @ApiProperty({ type: 'string', nullable: true })
  actorName!: string | null;
}

export class OrderDetailResponse extends Entity.OrderRecordResponse {
  @ApiPropertyOptional()
  branchName?: string;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  branchAddress?: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  customerName?: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  customerPhone?: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  warehouseName?: string | null;

  @ApiPropertyOptional()
  creatorName?: string;

  @ApiPropertyOptional()
  responsibleName?: string;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  sellerName?: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  shipperName?: string | null;

  @ApiPropertyOptional({ isArray: true, type: () => OrderHistoryResponse })
  history?: OrderHistoryResponse[];

  @ApiProperty({ isArray: true, type: () => OrderLineResponse })
  items!: OrderLineResponse[];
}

export class ReturnDetailResponse extends Entity.SaleReturnRecordResponse {
  @ApiProperty({ isArray: true, type: () => Entity.ReturnItemRecordResponse })
  items!: Entity.ReturnItemRecordResponse[];

  @ApiProperty({ isArray: true, type: () => Entity.RefundRecordResponse })
  refunds!: Entity.RefundRecordResponse[];
}

export class PurchaseProductResponse extends PickType(Entity.ProductRecordResponse, [
  'id',
  'name',
  'code',
  'sku',
  'imageUrl',
  'sellingPrice',
] as const) {}

export class PurchaseDetailItemResponse extends Entity.PurchaseItemRecordResponse {
  @ApiPropertyOptional({ type: () => PurchaseProductResponse, nullable: true })
  product?: PurchaseProductResponse | null;
}

export class PurchaseDetailResponse extends Entity.PurchaseRecordResponse {
  @ApiProperty({ isArray: true, type: () => PurchaseDetailItemResponse })
  items!: PurchaseDetailItemResponse[];
}

export class StockTransferDetailResponse extends Entity.StockTransferRecordResponse {
  @ApiProperty({ isArray: true, type: () => Entity.StockTransferItemRecordResponse })
  items!: Entity.StockTransferItemRecordResponse[];
}

export class StockAdjustmentDetailResponse extends Entity.StockAdjustmentRecordResponse {
  @ApiProperty({ isArray: true, type: () => Entity.StockAdjustmentItemRecordResponse })
  items!: Entity.StockAdjustmentItemRecordResponse[];

  @ApiPropertyOptional({
    type: 'object',
    nullable: true,
    additionalProperties: { type: 'string', nullable: true },
  })
  creator?: { fullName: string; phone: string | null; username: string } | null;

  @ApiPropertyOptional({ type: 'object', nullable: true, additionalProperties: { type: 'string' } })
  approver?: { fullName: string; username: string } | null;
}

export class ComboComponentProductResponse extends PickType(Entity.ProductRecordResponse, [
  'id',
  'name',
  'code',
  'sku',
  'imageUrl',
  'purchasePrice',
] as const) {}

export class ComboDetailItemResponse extends Entity.ComboItemRecordResponse {
  @ApiPropertyOptional({ type: () => ComboComponentProductResponse })
  product?: ComboComponentProductResponse;
}

export class ComboDetailResponse extends Entity.ComboRecordResponse {
  @ApiProperty({ isArray: true, type: () => ComboDetailItemResponse })
  items!: ComboDetailItemResponse[];
}

export class RolePermissionDetailResponse extends Entity.RolePermissionRecordResponse {
  @ApiProperty({ type: () => Entity.PermissionRecordResponse })
  permissions!: Entity.PermissionRecordResponse;
}

export class ImportProductsResultResponse {
  @ApiProperty({ type: 'number' })
  imported!: number;

  @ApiProperty({ isArray: true, type: () => Entity.ProductRecordResponse })
  data!: Entity.ProductRecordResponse[];
}

export class ImportCustomersResultResponse {
  @ApiProperty({ type: 'number' })
  imported!: number;

  @ApiProperty({ isArray: true, type: () => Entity.CustomerRecordResponse })
  data!: Entity.CustomerRecordResponse[];
}

export class SubscriptionPurchaseResponse {
  @ApiProperty({ type: () => Entity.SubscriptionRecordResponse })
  subscription!: Entity.SubscriptionRecordResponse;

  @ApiProperty({ type: () => Entity.SubscriptionPaymentRecordResponse, nullable: true })
  payment!: Entity.SubscriptionPaymentRecordResponse | null;

  @ApiProperty({ type: 'boolean' })
  requiresConfirmation!: boolean;
}

export class ResourceSummaryResponse {
  @ApiProperty({ type: 'number' })
  orders!: number;

  @ApiProperty({ type: 'string' })
  completedSales!: string;

  @ApiProperty({ type: 'number' })
  purchases!: number;

  @ApiProperty({ type: 'string' })
  completedPurchases!: string;
}

export class ProductStockResponse {
  @ApiProperty({ type: 'string' })
  productId!: string;

  @ApiProperty({ type: 'string' })
  quantity!: string;

  @ApiProperty({ type: 'string' })
  reservedQuantity!: string;

  @ApiProperty({ type: 'string' })
  availableQuantity!: string;
}

export class BranchStockResponse {
  @ApiProperty({ type: 'string', nullable: true })
  branchId!: string | null;

  @ApiProperty({ type: 'string' })
  quantity!: string;

  @ApiProperty({ type: 'string' })
  reservedQuantity!: string;
}

export class ComboAvailabilityResponse {
  @ApiProperty({ type: 'string' })
  comboId!: string;

  @ApiProperty({ type: 'string' })
  warehouseId!: string;

  @ApiProperty({ type: 'number' })
  available!: number;
}

export class StockCheckLineResponse {
  @ApiProperty({ type: 'string' })
  productId!: string;

  @ApiProperty({ type: 'string' })
  requested!: string;

  @ApiProperty({ type: 'string' })
  available!: string;

  @ApiProperty({ type: 'boolean' })
  sufficient!: boolean;
}

export class StockCheckResponse {
  @ApiProperty({ type: 'boolean' })
  available!: boolean;

  @ApiProperty({ isArray: true, type: () => StockCheckLineResponse })
  items!: StockCheckLineResponse[];
}

export class WarehouseStockCheckResponse extends StockCheckResponse {
  @ApiProperty({ type: 'string' })
  warehouseId!: string;
}

export class InventoryAvailabilityResponse extends Entity.InventoryRecordResponse {
  @ApiProperty({ type: 'string' })
  availableQuantity!: string;
}

export class WarehouseProductStockResponse extends PartialType(Entity.InventoryRecordResponse) {
  @ApiProperty({ type: 'string' })
  warehouseId!: string;

  @ApiProperty({ type: 'string' })
  productId!: string;

  @ApiProperty({ type: 'string' })
  quantity!: string;

  @ApiProperty({ type: 'string' })
  reservedQuantity!: string;

  @ApiProperty({ type: 'string' })
  availableQuantity!: string;
}

export class CashSummaryResponse {
  @ApiProperty({ type: 'string' })
  income!: string;

  @ApiProperty({ type: 'string' })
  expense!: string;

  @ApiProperty({ type: 'string' })
  net!: string;
}

export class PaymentSummaryResponse {
  @ApiProperty({ type: 'string' })
  received!: string;

  @ApiProperty({ type: 'string' })
  refunded!: string;

  @ApiProperty({ type: 'string' })
  net!: string;
}

export class SettlementPreviewResponse {
  @ApiProperty({ type: 'string' })
  branchId!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  periodStart!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  periodEnd!: string;

  @ApiProperty({ type: 'string' })
  openingCash!: string;

  @ApiProperty({ type: 'string' })
  cashPayments!: string;

  @ApiProperty({ type: 'string' })
  cashRefunds!: string;

  @ApiProperty({ type: 'string' })
  manualIncome!: string;

  @ApiProperty({ type: 'string' })
  manualExpense!: string;

  @ApiProperty({ type: 'string' })
  systemCash!: string;
}

export class PosContextResponse {
  @ApiProperty({ type: 'boolean' })
  payosEnabled!: boolean;

  @ApiProperty({ isArray: true, type: () => Entity.BranchRecordResponse })
  branches!: Entity.BranchRecordResponse[];

  @ApiProperty({ isArray: true, type: () => Entity.WarehouseRecordResponse })
  warehouses!: Entity.WarehouseRecordResponse[];

  @ApiProperty({ type: () => Entity.BusinessSettingRecordResponse, nullable: true })
  settings!: Entity.BusinessSettingRecordResponse | null;

  @ApiProperty({ isArray: true, type: 'string' })
  paymentMethods!: string[];
}

export class PromotionCalculationResponse {
  @ApiProperty({ type: 'string' })
  promotionId!: string;

  @ApiProperty({ type: 'string' })
  discountAmount!: string;
}

export class SalesSummaryResponse {
  @ApiProperty({ type: 'number' })
  completedOrders!: number;

  @ApiProperty({ type: 'number' })
  returnedOrders!: number;

  @ApiProperty({ type: 'number' })
  purchasingCustomers!: number;

  @ApiProperty({ type: 'string' })
  grossRevenue!: string;

  @ApiProperty({ type: 'string' })
  creditedRevenue!: string;

  @ApiProperty({ type: 'string' })
  netRevenue!: string;

  @ApiPropertyOptional({ type: 'string' })
  salesCost?: string;

  @ApiPropertyOptional({ type: 'string' })
  recoveredCost?: string;

  @ApiPropertyOptional({ type: 'string' })
  grossProfit?: string;

  @ApiProperty({ type: 'string' })
  tax!: string;

  @ApiProperty({ type: 'string' })
  averageOrderValue!: string;
}

export class SalesRevenueDayResponse {
  @ApiProperty()
  date!: string;

  @ApiProperty()
  orders!: number;

  @ApiProperty()
  revenue!: string;

  @ApiProperty()
  refunds!: string;

  @ApiProperty()
  netRevenue!: string;
}

export class SalesReportResponse extends SalesSummaryResponse {
  @ApiProperty({ isArray: true, type: () => ValueGroupResponse })
  daily!: ValueGroupResponse[];

  @ApiProperty({ isArray: true, type: () => SalesRevenueDayResponse })
  dailyRevenue!: SalesRevenueDayResponse[];

  @ApiProperty({ isArray: true, type: () => Entity.OrderRecordResponse })
  orders!: Entity.OrderRecordResponse[];

  @ApiProperty({ isArray: true, type: () => Entity.RefundRecordResponse })
  refunds!: Entity.RefundRecordResponse[];
}

export class ProductPerformanceResponse {
  @ApiProperty({ type: 'string' })
  productId!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string' })
  quantity!: string;

  @ApiPropertyOptional({ type: 'string' })
  salesCost?: string;
}

export class BranchPerformanceResponse {
  @ApiProperty({ type: 'string' })
  branchId!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'number' })
  orders!: number;

  @ApiProperty({ type: 'string' })
  revenue!: string;

  @ApiProperty({ type: 'string' })
  refunded!: string;

  @ApiProperty({ type: 'string' })
  netRevenue!: string;
}

export class RevenueDayResponse {
  @ApiProperty({ type: 'string' })
  date!: string;

  @ApiProperty({ type: 'number' })
  orders!: number;

  @ApiProperty({ type: 'string' })
  revenue!: string;

  @ApiProperty({ type: 'string' })
  refunds!: string;

  @ApiProperty({ type: 'string' })
  netRevenue!: string;
}

export class OrderStatusCountResponse {
  @ApiProperty({ type: 'string' })
  status!: string;

  @ApiProperty({ type: 'number' })
  count!: number;
}

export class ValueGroupResponse {
  @ApiProperty({ type: 'string', nullable: true })
  key!: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  name?: string | null;

  @ApiProperty({ type: 'number' })
  count!: number;

  @ApiProperty({ type: 'string' })
  amount!: string;
}

export class PurchasesReportResponse {
  @ApiProperty({ type: 'number' })
  count!: number;

  @ApiProperty({ type: 'string' })
  subtotal!: string;

  @ApiProperty({ type: 'string' })
  discount!: string;

  @ApiProperty({ type: 'string' })
  tax!: string;

  @ApiProperty({ type: 'string', description: 'Tổng giá trị đặt hàng' })
  total!: string;

  @ApiProperty({ type: 'string', description: 'Tổng giá trị hàng đã thực nhận' })
  receivedTotal!: string;

  @ApiProperty({ isArray: true, type: () => ValueGroupResponse })
  suppliers!: ValueGroupResponse[];
}

export class CashflowReportResponse {
  @ApiProperty({ type: 'string' })
  inflow!: string;

  @ApiProperty({ type: 'string' })
  outflow!: string;

  @ApiProperty({ type: 'string' })
  net!: string;

  @ApiProperty({ isArray: true, type: () => ValueGroupResponse })
  payments!: ValueGroupResponse[];

  @ApiProperty({ isArray: true, type: () => ValueGroupResponse })
  refunds!: ValueGroupResponse[];
}

export class InventoryValueLineResponse extends Entity.InventoryRecordResponse {
  @ApiProperty({ type: 'string' })
  availableQuantity!: string;

  @ApiPropertyOptional({ type: 'string' })
  stockValue?: string;
}

export class HistoricalInventoryValueLineResponse extends PartialType(
  Entity.InventoryRecordResponse,
) {
  @ApiPropertyOptional({ type: String })
  availableQuantity?: string;

  @ApiProperty({ type: 'string' })
  warehouseId!: string;

  @ApiProperty({ type: 'string' })
  productId!: string;

  @ApiProperty({ type: 'string' })
  quantity!: string;

  @ApiPropertyOptional({ type: String })
  productName?: string;

  @ApiPropertyOptional({ type: String })
  productCode?: string;

  @ApiPropertyOptional({ type: String })
  warehouseName?: string;

  @ApiPropertyOptional({ type: 'string' })
  stockValue?: string;
}

export class InventoryValuationResponse {
  @ApiPropertyOptional({
    type: 'string',
    description: 'Total valuation at the requested time, subject to cost visibility',
  })
  stockValue?: string;

  @ApiProperty({ type: String, description: 'ISO timestamp or the requested YYYY-MM-DD date' })
  asOf!: string;

  @ApiProperty({ type: 'boolean' })
  historical!: boolean;

  @ApiProperty({ isArray: true, type: () => HistoricalInventoryValueLineResponse })
  items!: HistoricalInventoryValueLineResponse[];
}

export class InventoryAlertsResponse {
  @ApiProperty({ isArray: true, type: () => InventoryValueLineResponse })
  lowStock!: InventoryValueLineResponse[];

  @ApiProperty({ isArray: true, type: () => InventoryValueLineResponse })
  outOfStock!: InventoryValueLineResponse[];
}

export class GetInventorySettingsDataResponse extends PickType(
  Entity.BusinessSettingRecordResponse,
  ['allowNegativeStock', 'defaultWarehouseId'] as const,
) {}

export class GetBusinessSettingsDataResponse extends PickType(
  Entity.BusinessSettingRecordResponse,
  [
    'defaultTaxRate',
    'allowNegativeStock',
    'invoicePrefix',
    'orderPrefix',
    'currency',
    'timezone',
    'defaultWarehouseId',
  ] as const,
) {}

export class GetOrderSettingsDataResponse extends PickType(Entity.BusinessSettingRecordResponse, [
  'orderPrefix',
  'invoicePrefix',
  'defaultWarehouseId',
] as const) {}

export class GetTaxSettingsDataResponse extends PickType(Entity.BusinessSettingRecordResponse, [
  'defaultTaxRate',
] as const) {}

export class SubscriptionConfirmationResponse {
  @ApiProperty({ type: () => Entity.SubscriptionRecordResponse })
  subscription!: Entity.SubscriptionRecordResponse;

  @ApiProperty({ type: () => Entity.SubscriptionPaymentRecordResponse })
  payment!: Entity.SubscriptionPaymentRecordResponse;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  confirmedBy!: string | null;
}
