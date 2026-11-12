import { ApiProperty } from '@nestjs/swagger';
import { InventoryResponseModel } from '../inventory/stock/inventory.response.js';

export class DashboardResponseModel {
  @ApiProperty({ type: 'integer' })
  salesOrderCount!: number;

  @ApiProperty()
  salesAmount!: string;

  @ApiProperty()
  outstandingReceivable!: string;

  @ApiProperty()
  overdueReceivable!: string;

  @ApiProperty({ type: 'integer' })
  lowStockProductCount!: number;

  @ApiProperty({ type: 'integer' })
  pendingApprovals!: number;

  @ApiProperty({ type: 'integer' })
  pendingDeliveries!: number;
}

export class SalesReportPeriodModel {
  @ApiProperty()
  period!: string;

  @ApiProperty({ type: 'integer' })
  orderCount!: number;

  @ApiProperty()
  amount!: string;
}

export class SalesReportResponseModel {
  @ApiProperty({ type: 'integer' })
  totalOrders!: number;

  @ApiProperty()
  totalAmount!: string;

  @ApiProperty({ type: () => [SalesReportPeriodModel] })
  rows!: SalesReportPeriodModel[];
}

export class PurchasesReportResponseModel {
  @ApiProperty({ type: 'integer' })
  totalOrders!: number;

  @ApiProperty()
  orderedAmount!: string;

  @ApiProperty()
  receivedQuantity!: string;
}

export class InventoryReportResponseModel {
  @ApiProperty({ type: 'integer' })
  totalProducts!: number;

  @ApiProperty()
  totalQuantity!: string;

  @ApiProperty()
  totalReservedQuantity!: string;

  @ApiProperty({ type: () => [InventoryResponseModel] })
  items!: InventoryResponseModel[];
}

export class ReceivableCustomerModel {
  @ApiProperty({ format: 'uuid' })
  customerId!: string;

  @ApiProperty()
  customerName!: string;

  @ApiProperty()
  outstandingAmount!: string;

  @ApiProperty()
  overdueAmount!: string;
}

export class ReceivablesReportResponseModel {
  @ApiProperty()
  totalReceivable!: string;

  @ApiProperty()
  overdueReceivable!: string;

  @ApiProperty({ type: () => [ReceivableCustomerModel] })
  customers!: ReceivableCustomerModel[];
}
