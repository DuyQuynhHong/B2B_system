import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { IsOrderDate, TrimOrderString } from './import-order-fields.js';
import { ImportOrderItemDto } from './import-order-item.dto.js';

export class CreateImportOrderDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  supplierId!: string;

  @ApiProperty({ type: String, format: 'date' })
  @IsOrderDate()
  orderDate!: string;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @IsOrderDate()
  expectedDate?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 4000 })
  @IsOptional()
  @TrimOrderString()
  @IsString()
  @MaxLength(4000)
  note?: string | null;

  @ApiProperty({ type: () => [ImportOrderItemDto], minItems: 1, maxItems: 500 })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ArrayUnique((item: ImportOrderItemDto) =>
    typeof item?.productId === 'string' ? item.productId.toLowerCase() : item?.productId,
  )
  @ValidateNested({ each: true })
  @Type(() => ImportOrderItemDto)
  items!: ImportOrderItemDto[];
}
