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
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { stock_adjustment_status } from '../../../../generated/prisma/enums.js';
import { DocumentQueryDto, DocumentReasonDto } from '../../../common/document-query.js';
import { uuidKey } from '../../../common/request-validation.js';

export class StockAdjustmentItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  productId!: string;

  @ApiProperty({ type: String, example: '10.000' })
  @IsString()
  @Matches(/^\d{1,15}(?:\.\d{1,3})?$/)
  actualQuantity!: string;
}

export class CreateStockAdjustmentDto extends DocumentReasonDto {
  @ApiProperty({ type: () => [StockAdjustmentItemDto], minItems: 1, maxItems: 500 })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ArrayUnique(uuidKey)
  @Type(() => StockAdjustmentItemDto)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  items!: StockAdjustmentItemDto[];
}

export class UpdateStockAdjustmentDto {
  @ApiPropertyOptional({ maxLength: 2000 })
  @ValidateIf((_o, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/\S/)
  @MaxLength(2000)
  reason?: string;

  @ApiPropertyOptional({ type: () => [StockAdjustmentItemDto], minItems: 1, maxItems: 500 })
  @ValidateIf((_o, value) => value !== undefined)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ArrayUnique(uuidKey)
  @Type(() => StockAdjustmentItemDto)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  items?: StockAdjustmentItemDto[];
}

export class StockAdjustmentsQueryDto extends DocumentQueryDto {
  @ApiPropertyOptional({ enum: stock_adjustment_status })
  @IsOptional()
  @IsEnum(stock_adjustment_status)
  status?: stock_adjustment_status;
}
