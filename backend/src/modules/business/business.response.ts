import { ApiProperty } from '@nestjs/swagger';
import type { SuccessResponse } from '../../common/responses/api-response.types.js';

export class BusinessResponse {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  taxCode!: string | null;

  @ApiProperty({ type: String, nullable: true })
  contactPhone!: string | null;

  @ApiProperty({ type: String, nullable: true })
  email!: string | null;

  @ApiProperty({ type: String, nullable: true })
  address!: string | null;

  @ApiProperty({ type: String, nullable: true })
  logoDataUrl!: string | null;

  @ApiProperty({ type: String, nullable: true })
  bankName!: string | null;

  @ApiProperty({ type: String, nullable: true })
  bankAccountNumber!: string | null;

  @ApiProperty({ type: String, nullable: true })
  bankAccountHolder!: string | null;

  @ApiProperty({ enum: ['ACTIVE', 'INACTIVE'] })
  status!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: string;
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
  startAt!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  endAt!: string;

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

export type GetBusinessOutput = SuccessResponse<BusinessResponse>;

export type UpdateBusinessOutput = SuccessResponse<BusinessResponse>;

export type GetBusinessUsageOutput = SuccessResponse<BusinessUsageResponse>;

export type GetBusinessLimitsOutput = SuccessResponse<BusinessLimitsResponse>;
