import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { delivery_status } from '../../../../generated/prisma/enums.js';
import {
  IsCalendarDate,
  IsPositiveQuantity,
  IsTimestamp,
  trimInput,
} from '../../../common/request-validation.js';
import { SalesDocumentQueryDto } from '../../sales/shared/sales.dto.js';

export class DeliveryItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  saleOrderItemId!: string;

  @ApiProperty({ type: String, example: '5.000' })
  @IsPositiveQuantity()
  quantity!: string;
}

export class CreateDeliveryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_o, value) => value !== undefined)
  @IsUUID('4')
  shippingAddressId?: string;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @IsCalendarDate()
  deliveryDate?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID('4')
  assignedTo?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 4000 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MaxLength(4000)
  note?: string | null;

  @ApiProperty({ type: () => [DeliveryItemDto], minItems: 1, maxItems: 500 })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsObject({ each: true })
  @ArrayUnique((item: DeliveryItemDto | null) =>
    typeof item?.saleOrderItemId === 'string'
      ? item.saleOrderItemId.toLowerCase()
      : item?.saleOrderItemId,
  )
  @ValidateNested({ each: true })
  @Type(() => DeliveryItemDto)
  items!: DeliveryItemDto[];
}

export class UpdateDeliveryDto extends PartialType(CreateDeliveryDto, {
  skipNullProperties: false,
}) {}

export class DeliverDeliveryDto {
  @ApiProperty({ maxLength: 120 })
  @Transform(trimInput)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  receivedBy!: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @ValidateIf((_o, value) => value !== undefined)
  @IsTimestamp()
  deliveredAt?: string;

  @ApiPropertyOptional({ maxLength: 4000 })
  @ValidateIf((_o, value) => value !== undefined)
  @Transform(trimInput)
  @IsString()
  @MaxLength(4000)
  note?: string;
}

export class DeliveriesQueryDto extends SalesDocumentQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  salesOrderId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  assignedTo?: string;

  @ApiPropertyOptional({ enum: delivery_status })
  @IsOptional()
  @IsEnum(delivery_status)
  status?: delivery_status;
}
