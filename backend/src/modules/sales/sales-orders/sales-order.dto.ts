import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { order_payment_status, sales_order_status } from '../../../../generated/prisma/enums.js';
import { IsCalendarDate, trimInput, uuidKey } from '../../../common/request-validation.js';
import { IsMoney, PricedItemDto, SalesDocumentQueryDto } from '../shared/sales.dto.js';

export class SalesOrderItemDto extends PricedItemDto {
  @ApiPropertyOptional({ type: String, example: '10000.0000' })
  @ValidateIf((_o, value) => value !== undefined)
  @IsMoney()
  unitPrice?: string;
}

export class CreateSalesOrderDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  customerId!: string;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID('4')
  requestId?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID('4')
  quotationId?: string | null;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  shippingAddressId!: string;

  @ApiProperty({ format: 'date' })
  @IsCalendarDate()
  orderDate!: string;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @IsCalendarDate()
  paymentDueDate?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 4000 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MaxLength(4000)
  note?: string | null;

  @ApiPropertyOptional({ type: () => [SalesOrderItemDto], minItems: 1, maxItems: 500 })
  @ValidateIf((_o, value) => value !== undefined)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsObject({ each: true })
  @ArrayUnique(uuidKey)
  @ValidateNested({ each: true })
  @Type(() => SalesOrderItemDto)
  items?: SalesOrderItemDto[];
}

export class UpdateSalesOrderDto extends PartialType(CreateSalesOrderDto, {
  skipNullProperties: false,
}) {}

export type ReservationStrategy = 'FULL_ONLY' | 'PARTIAL';

export class ConfirmSalesOrderDto {
  @ApiProperty({ enum: ['FULL_ONLY', 'PARTIAL'] })
  @IsIn(['FULL_ONLY', 'PARTIAL'])
  reservationStrategy!: ReservationStrategy;
}

export class SalesOrdersQueryDto extends SalesDocumentQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  customerId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  requestId?: string;

  @ApiPropertyOptional({ enum: sales_order_status })
  @IsOptional()
  @IsEnum(sales_order_status)
  status?: sales_order_status;

  @ApiPropertyOptional({ enum: order_payment_status })
  @IsOptional()
  @IsEnum(order_payment_status)
  paymentStatus?: order_payment_status;
}
