import { ApiProperty } from '@nestjs/swagger';
import { Prisma, type invoices } from '../../../../generated/prisma/client.js';
import { invoice_status } from '../../../../generated/prisma/enums.js';
import { SalesDecimal } from '../../sales/shared/sales-calculation.js';

export const invoiceInclude = {
  invoice_items: { orderBy: { id: 'asc' as const } },
} satisfies Prisma.invoicesInclude;

export type InvoiceDetail = Prisma.invoicesGetPayload<{ include: typeof invoiceInclude }>;

export const mapInvoice = (row: invoices) => ({
  id: row.id,
  code: row.code,
  deliveryId: row.delivery_id,
  salesOrderId: row.sales_order_id,
  customerId: row.customer_id,
  invoiceDate: row.invoice_date.toISOString().slice(0, 10),
  dueDate: row.due_date.toISOString().slice(0, 10),
  status: row.status,
  subtotal: row.subtotal.toFixed(4),
  discountAmount: row.discount_amount.toFixed(4),
  taxAmount: row.tax_amount.toFixed(4),
  totalAmount: row.total_amount.toFixed(4),
  paidAmount: row.paid_amount.toFixed(4),
  outstandingAmount: new SalesDecimal(row.total_amount).minus(row.paid_amount).toFixed(4),
  voidReason: row.void_reason,
});

export const mapInvoiceDetail = (row: InvoiceDetail) => ({
  ...mapInvoice(row),
  items: row.invoice_items.map((item) => ({
    id: item.id,
    deliveryItemId: item.delivery_item_id,
    productId: item.product_id,
    quantity: item.quantity.toFixed(3),
    unitPrice: item.unit_price.toFixed(4),
    discountAmount: item.discount_amount.toFixed(4),
    taxAmount: item.tax_amount.toFixed(4),
    totalAmount: item.total_amount.toFixed(4),
  })),
});

export class InvoiceResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty({ format: 'uuid' })
  deliveryId!: string;

  @ApiProperty({ format: 'uuid' })
  salesOrderId!: string;

  @ApiProperty({ format: 'uuid' })
  customerId!: string;

  @ApiProperty({ format: 'date' })
  invoiceDate!: string;

  @ApiProperty({ format: 'date' })
  dueDate!: string;

  @ApiProperty({ enum: invoice_status })
  status!: invoice_status;

  @ApiProperty()
  subtotal!: string;

  @ApiProperty()
  discountAmount!: string;

  @ApiProperty()
  taxAmount!: string;

  @ApiProperty()
  totalAmount!: string;

  @ApiProperty()
  paidAmount!: string;

  @ApiProperty()
  outstandingAmount!: string;

  @ApiProperty({ type: String, nullable: true })
  voidReason!: string | null;
}

export class InvoiceItemModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  deliveryItemId!: string;

  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty()
  quantity!: string;

  @ApiProperty()
  unitPrice!: string;

  @ApiProperty()
  discountAmount!: string;

  @ApiProperty()
  taxAmount!: string;

  @ApiProperty()
  totalAmount!: string;
}

export class InvoiceDetailModel extends InvoiceResponseModel {
  @ApiProperty({ type: () => [InvoiceItemModel] })
  items!: InvoiceItemModel[];
}

export class CustomerReceivableResponseModel {
  @ApiProperty({ format: 'uuid' })
  customerId!: string;

  @ApiProperty()
  issuedAmount!: string;

  @ApiProperty()
  paidAmount!: string;

  @ApiProperty()
  outstandingAmount!: string;

  @ApiProperty()
  overdueAmount!: string;

  @ApiProperty({ type: () => [InvoiceResponseModel] })
  invoices!: InvoiceResponseModel[];
}
