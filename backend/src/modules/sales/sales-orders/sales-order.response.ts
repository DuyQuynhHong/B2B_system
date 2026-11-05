import { ApiProperty } from '@nestjs/swagger';
import { Prisma, type sales_orders } from '../../../../generated/prisma/client.js';
import { order_payment_status, sales_order_status } from '../../../../generated/prisma/enums.js';
import {
  productSummarySelect,
  ProductSummaryModel,
} from '../../catalog/shared/responses/product-summary.response.js';
import {
  CustomerAddressResponseModel,
  CustomerResponseModel,
  mapCustomerAddress,
  mapCustomerSummary,
} from '../../crm/shared/customer.response.js';
import { StockReservationResponseModel } from '../../inventory/stock-reservations/stock-reservation.response.js';

export const salesOrderInclude = {
  customers: { include: { customer_groups: true } },
  customer_addresses: true,
  sale_order_items: {
    include: {
      products: { select: productSummarySelect },
      stock_reservations: { where: { status: 'ACTIVE' as const } },
    },
    orderBy: { id: 'asc' as const },
  },
} satisfies Prisma.sales_ordersInclude;

export type SalesOrderDetail = Prisma.sales_ordersGetPayload<{ include: typeof salesOrderInclude }>;

export const mapSalesOrder = (row: sales_orders) => ({
  id: row.id,
  code: row.code,
  customerId: row.customer_id,
  requestId: row.request_id,
  quotationId: row.quotation_id,
  shippingAddressId: row.shipping_address_id,
  createdBy: row.created_by,
  status: row.status,
  orderDate: row.order_date.toISOString().slice(0, 10),
  subtotal: row.subtotal.toFixed(4),
  discountAmount: row.discount_amount.toFixed(4),
  taxAmount: row.tax_amount.toFixed(4),
  totalAmount: row.total_amount.toFixed(4),
  paymentDueDate: row.payment_due_date?.toISOString().slice(0, 10) ?? null,
  paymentStatus: row.payment_status,
  note: row.note,
});

export const mapSalesOrderDetail = (row: SalesOrderDetail) => ({
  ...mapSalesOrder(row),
  customer: mapCustomerSummary(row.customers),
  shippingAddress: mapCustomerAddress(row.customer_addresses),
  items: row.sale_order_items.map((item) => ({
    id: item.id,
    product: item.products,
    quantity: item.quantity.toFixed(3),
    unitPrice: item.unit_price.toFixed(4),
    discountPercent: item.discount_percent.toFixed(2),
    discountAmount: item.discount_amount.toFixed(4),
    taxPercent: item.tax_percent.toFixed(2),
    totalAmount: item.total_amount.toFixed(4),
    deliveredQuantity: item.delivered_quantity.toFixed(3),
    reservedQuantity: item.stock_reservations
      .reduce((sum, row) => sum.plus(row.quantity), new Prisma.Decimal(0))
      .toFixed(3),
    remainingToDeliver: item.quantity.minus(item.delivered_quantity).toFixed(3),
  })),
});

export class SalesOrderResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty({ format: 'uuid' })
  customerId!: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  requestId!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  quotationId!: string | null;

  @ApiProperty({ format: 'uuid' })
  shippingAddressId!: string;

  @ApiProperty({ format: 'uuid' })
  createdBy!: string;

  @ApiProperty({ enum: sales_order_status })
  status!: sales_order_status;

  @ApiProperty({ format: 'date' })
  orderDate!: string;

  @ApiProperty()
  subtotal!: string;

  @ApiProperty()
  discountAmount!: string;

  @ApiProperty()
  taxAmount!: string;

  @ApiProperty()
  totalAmount!: string;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  paymentDueDate!: string | null;

  @ApiProperty({ enum: order_payment_status })
  paymentStatus!: order_payment_status;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;
}

export class SaleOrderItemResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: () => ProductSummaryModel })
  product!: ProductSummaryModel;

  @ApiProperty()
  quantity!: string;

  @ApiProperty()
  unitPrice!: string;

  @ApiProperty()
  discountPercent!: string;

  @ApiProperty()
  discountAmount!: string;

  @ApiProperty()
  taxPercent!: string;

  @ApiProperty()
  totalAmount!: string;

  @ApiProperty()
  deliveredQuantity!: string;

  @ApiProperty()
  reservedQuantity!: string;

  @ApiProperty()
  remainingToDeliver!: string;
}

export class SalesOrderDetailResponseModel extends SalesOrderResponseModel {
  @ApiProperty({ type: () => CustomerResponseModel })
  customer!: CustomerResponseModel;

  @ApiProperty({ type: () => CustomerAddressResponseModel })
  shippingAddress!: CustomerAddressResponseModel;

  @ApiProperty({ type: () => [SaleOrderItemResponseModel] })
  items!: SaleOrderItemResponseModel[];
}

export class OrderStockItemModel {
  @ApiProperty({ format: 'uuid' })
  saleOrderItemId!: string;

  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty()
  orderedQuantity!: string;

  @ApiProperty()
  alreadyReservedQuantity!: string;

  @ApiProperty()
  availableQuantity!: string;

  @ApiProperty()
  canReserveQuantity!: string;

  @ApiProperty()
  shortageQuantity!: string;
}

export class OrderStockCheckResponseModel {
  @ApiProperty({ format: 'uuid' })
  salesOrderId!: string;

  @ApiProperty()
  canFullyReserve!: boolean;

  @ApiProperty({ type: () => [OrderStockItemModel] })
  items!: OrderStockItemModel[];
}

export class OrderShortageModel {
  @ApiProperty({ format: 'uuid' })
  saleOrderItemId!: string;

  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty()
  shortageQuantity!: string;
}

export class SalesOrderConfirmResponseModel {
  @ApiProperty({ type: () => SalesOrderDetailResponseModel })
  order!: SalesOrderDetailResponseModel;

  @ApiProperty({ type: () => [StockReservationResponseModel] })
  reservations!: StockReservationResponseModel[];

  @ApiProperty({ type: () => [OrderShortageModel] })
  shortages!: OrderShortageModel[];
}

export class SalesOrderCancelResponseModel {
  @ApiProperty({ type: () => SalesOrderDetailResponseModel })
  order!: SalesOrderDetailResponseModel;

  @ApiProperty({ type: () => [StockReservationResponseModel] })
  releasedReservations!: StockReservationResponseModel[];
}

export class OrderPaymentSummaryResponseModel {
  @ApiProperty({ format: 'uuid' })
  salesOrderId!: string;

  @ApiProperty()
  totalAmount!: string;

  @ApiProperty()
  invoicedAmount!: string;

  @ApiProperty()
  unbilledAmount!: string;

  @ApiProperty()
  paidAmount!: string;

  @ApiProperty()
  outstandingAmount!: string;

  @ApiProperty()
  invoiceOutstandingAmount!: string;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  paymentDueDate!: string | null;

  @ApiProperty({ enum: order_payment_status })
  paymentStatus!: order_payment_status;
}
