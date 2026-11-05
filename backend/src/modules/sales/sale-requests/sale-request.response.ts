import { ApiProperty } from '@nestjs/swagger';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { entity_status, sale_request_status } from '../../../../generated/prisma/enums.js';
import {
  ProductSummaryModel,
  productSummarySelect,
} from '../../catalog/shared/responses/product-summary.response.js';

export const requestInclude = {
  customer_contacts: {
    include: { positions: true, customers: { include: { customer_groups: true } } },
  },
} satisfies Prisma.sale_requestsInclude;

export const requestDetailInclude = {
  ...requestInclude,
  sale_request_items: {
    include: { products: { select: productSummarySelect } },
    orderBy: { id: 'asc' as const },
  },
} satisfies Prisma.sale_requestsInclude;
type RequestRow = Prisma.sale_requestsGetPayload<{ include: typeof requestInclude }>;

export type SaleRequestDetail = Prisma.sale_requestsGetPayload<{
  include: typeof requestDetailInclude;
}>;

export const mapSaleRequest = (row: RequestRow) => ({
  id: row.id,
  code: row.code,
  status: row.status,
  requestedDate: row.requested_date.toISOString().slice(0, 10),
  note: row.note,
  requestedByContact: {
    id: row.customer_contacts.id,
    customerId: row.customer_contacts.customer_id,
    name: row.customer_contacts.name,
    phone: row.customer_contacts.phone,
    email: row.customer_contacts.email,
    position: row.customer_contacts.positions,
    isPrimary: row.customer_contacts.is_primary,
  },
});

export const mapSaleRequestDetail = (row: SaleRequestDetail) => {
  const customer = row.customer_contacts.customers;

  return {
    ...mapSaleRequest(row),
    customer: {
      id: customer.id,
      code: customer.code,
      name: customer.name,
      taxCode: customer.tax_code,
      email: customer.email,
      phone: customer.phone,
      status: customer.status,
      customerGroup: customer.customer_groups,
      createdAt: customer.created_at,
      updatedAt: customer.updated_at,
    },
    items: row.sale_request_items.map((item) => ({
      id: item.id,
      product: item.products,
      quantity: item.quantity.toFixed(3),
      note: item.note,
    })),
  };
};

class PositionModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;
}

class CustomerGroupModel extends PositionModel {
  @ApiProperty({ type: String, nullable: true })
  description!: string | null;
}

class RequestedByContactModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  customerId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  phone!: string | null;

  @ApiProperty({ type: String, nullable: true })
  email!: string | null;

  @ApiProperty({ type: () => PositionModel, nullable: true })
  position!: PositionModel | null;

  @ApiProperty()
  isPrimary!: boolean;
}

class RequestCustomerModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  taxCode!: string | null;

  @ApiProperty({ type: String, nullable: true })
  email!: string | null;

  @ApiProperty({ type: String, nullable: true })
  phone!: string | null;

  @ApiProperty({ enum: entity_status })
  status!: entity_status;

  @ApiProperty({ type: () => CustomerGroupModel, nullable: true })
  customerGroup!: CustomerGroupModel | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;
}

export class SaleRequestResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty({ enum: sale_request_status })
  status!: sale_request_status;

  @ApiProperty({ format: 'date' })
  requestedDate!: string;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;

  @ApiProperty({ type: () => RequestedByContactModel })
  requestedByContact!: RequestedByContactModel;
}

class SaleRequestItemModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: () => ProductSummaryModel })
  product!: ProductSummaryModel;

  @ApiProperty()
  quantity!: string;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;
}

export class SaleRequestDetailResponseModel extends SaleRequestResponseModel {
  @ApiProperty({ type: () => RequestCustomerModel })
  customer!: RequestCustomerModel;

  @ApiProperty({ type: () => [SaleRequestItemModel] })
  items!: SaleRequestItemModel[];
}
