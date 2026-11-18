import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsObject,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { return_item_condition, sale_return_status } from '../../../../generated/prisma/enums.js';
import { DocumentQueryDto, DocumentReasonDto } from '../../../common/document-query.js';
import { IsPositiveQuantity, trimInput } from '../../../common/request-validation.js';

export class SaleReturnItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  saleOrderItemId!: string;

  @ApiProperty({ type: String })
  @IsPositiveQuantity()
  quantity!: string;

  @ApiProperty({ enum: return_item_condition })
  @IsEnum(return_item_condition)
  condition!: return_item_condition;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 2000 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class CreateSaleReturnDto extends DocumentReasonDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  salesOrderId!: string;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID('4')
  requestedByContactId?: string | null;

  @ApiProperty({ type: () => [SaleReturnItemDto], minItems: 1, maxItems: 500 })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ArrayUnique((item: SaleReturnItemDto) =>
    typeof item?.saleOrderItemId === 'string'
      ? item.saleOrderItemId.toLowerCase()
      : item?.saleOrderItemId,
  )
  @Type(() => SaleReturnItemDto)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  items!: SaleReturnItemDto[];
}

export class SaleReturnsQueryDto extends DocumentQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  salesOrderId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  customerId?: string;

  @ApiPropertyOptional({ enum: sale_return_status })
  @IsOptional()
  @IsEnum(sale_return_status)
  status?: sale_return_status;
}
