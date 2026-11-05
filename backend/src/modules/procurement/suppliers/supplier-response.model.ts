import { ApiProperty } from '@nestjs/swagger';
import type { SupplierResponse } from './supplier-response.interface.js';
import { SupplierStatus } from './supplier-status.enum.js';

// Swagger requires a runtime class; the interface is the service contract.
export class SupplierResponseModel implements SupplierResponse {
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

  @ApiProperty({ type: String, nullable: true })
  address!: string | null;

  @ApiProperty({ enum: SupplierStatus })
  status!: SupplierStatus;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}
