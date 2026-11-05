import { ApiProperty } from '@nestjs/swagger';
import type { Prisma, customer_addresses } from '../../../../generated/prisma/client.js';
import { entity_status } from '../../../../generated/prisma/enums.js';

type Customer = Prisma.customersGetPayload<{ include: { customer_groups: true } }>;

export const mapCustomerSummary = (row: Customer) => ({
  id: row.id,
  code: row.code,
  name: row.name,
  taxCode: row.tax_code,
  email: row.email,
  phone: row.phone,
  status: row.status,
  customerGroup: row.customer_groups,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const mapCustomerAddress = (row: customer_addresses) => ({
  id: row.id,
  customerId: row.customer_id,
  address: row.address,
  province: row.province,
  district: row.district,
  ward: row.ward,
  isDefault: row.is_default,
});

class CustomerGroupResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;
}

export class CustomerResponseModel {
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

  @ApiProperty({ type: () => CustomerGroupResponseModel, nullable: true })
  customerGroup!: CustomerGroupResponseModel | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;
}

export class CustomerAddressResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  customerId!: string;

  @ApiProperty()
  address!: string;

  @ApiProperty({ type: String, nullable: true })
  province!: string | null;

  @ApiProperty({ type: String, nullable: true })
  district!: string | null;

  @ApiProperty({ type: String, nullable: true })
  ward!: string | null;

  @ApiProperty()
  isDefault!: boolean;
}
