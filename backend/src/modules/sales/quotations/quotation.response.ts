import { ApiProperty } from '@nestjs/swagger';
import type { Prisma, quotations } from '../../../../generated/prisma/client.js';
import { quotation_status } from '../../../../generated/prisma/enums.js';

export const quotationInclude = {
  quotation_items: { orderBy: { id: 'asc' as const } },
} satisfies Prisma.quotationsInclude;

export type QuotationDetail = Prisma.quotationsGetPayload<{ include: typeof quotationInclude }>;

export const mapQuotation = (row: quotations) => ({
  id: row.id,
  code: row.code,
  customerId: row.customer_id,
  saleRequestId: row.sale_request_id,
  createdBy: row.created_by,
  status: row.status,
  validFrom: row.valid_from.toISOString().slice(0, 10),
  validUntil: row.valid_until.toISOString().slice(0, 10),
  subtotal: row.subtotal.toFixed(4),
  discountAmount: row.discount_amount.toFixed(4),
  taxAmount: row.tax_amount.toFixed(4),
  totalAmount: row.total_amount.toFixed(4),
  note: row.note,
  rejectionReason: row.rejection_reason,
});

export const mapQuotationDetail = (row: QuotationDetail) => ({
  ...mapQuotation(row),
  items: row.quotation_items.map((item) => ({
    id: item.id,
    productId: item.product_id,
    quantity: item.quantity.toFixed(3),
    unitPrice: item.unit_price.toFixed(4),
    discountPercent: item.discount_percent.toFixed(2),
    discountAmount: item.discount_amount.toFixed(4),
    taxPercent: item.tax_percent.toFixed(2),
    totalAmount: item.total_amount.toFixed(4),
  })),
});

export class QuotationResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty({ format: 'uuid' })
  customerId!: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  saleRequestId!: string | null;

  @ApiProperty({ format: 'uuid' })
  createdBy!: string;

  @ApiProperty({ enum: quotation_status })
  status!: quotation_status;

  @ApiProperty({ format: 'date' })
  validFrom!: string;

  @ApiProperty({ format: 'date' })
  validUntil!: string;

  @ApiProperty()
  subtotal!: string;

  @ApiProperty()
  discountAmount!: string;

  @ApiProperty()
  taxAmount!: string;

  @ApiProperty()
  totalAmount!: string;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;

  @ApiProperty({ type: String, nullable: true })
  rejectionReason!: string | null;
}

export class QuotationItemResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  productId!: string;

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
}

export class QuotationDetailResponseModel extends QuotationResponseModel {
  @ApiProperty({ type: () => [QuotationItemResponseModel] })
  items!: QuotationItemResponseModel[];
}
