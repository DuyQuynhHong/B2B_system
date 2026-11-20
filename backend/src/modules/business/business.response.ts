import { ApiProperty } from '@nestjs/swagger';

export class BusinessResponse {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  taxCode!: string | null;

  @ApiProperty({ enum: ['ACTIVE', 'INACTIVE'] })
  status!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;
}

export class BusinessUsageResponse {
  @ApiProperty()
  branches!: number;

  @ApiProperty()
  warehouses!: number;

  @ApiProperty()
  products!: number;

  @ApiProperty()
  employees!: number;
}

export class BusinessLimitsResponse {
  @ApiProperty()
  subscriptionId!: string;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  active!: boolean;

  @ApiProperty({ type: String, format: 'date-time' })
  startAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  endAt!: Date;

  @ApiProperty()
  planCode!: string;

  @ApiProperty()
  planName!: string;

  @ApiProperty()
  maxBranches!: number;

  @ApiProperty()
  maxWarehouses!: number;

  @ApiProperty()
  maxProducts!: number;

  @ApiProperty()
  maxEmployees!: number;

  @ApiProperty({ type: [String] })
  featureCodes!: string[];
}
