import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { Prisma } from '../../../generated/prisma/client.js';
import type { PaginatedResponse } from '../../common/responses/api-response.types.js';

export class AuditLogResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiProperty({ format: 'uuid' })
  actorUserId!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  branchId!: string | null;

  @ApiProperty({ example: 'orders.updateOrder' })
  action!: string;

  @ApiProperty({ example: 'Order' })
  resource!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  resourceId!: string | null;

  @ApiProperty({ format: 'uuid' })
  requestId!: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true, nullable: true })
  before!: Prisma.JsonValue;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true, nullable: true })
  after!: Prisma.JsonValue;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true, nullable: true })
  input!: Prisma.JsonValue;

  @ApiProperty({ format: 'date-time' })
  createdAt!: Date;
}

export type ListAuditLogsOutput = PaginatedResponse<AuditLogResponse>;
