import { ApiPropertyOptional } from '@nestjs/swagger';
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
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { IsOrderDate, TrimOrderString } from './import-order-fields.js';
import { ImportOrderItemDto } from './import-order-item.dto.js';

export class UpdateImportOrderDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID('4')
  supplierId?: string;

  @ApiPropertyOptional({ type: String, format: 'date' })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsOrderDate()
  orderDate?: string;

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

  @ApiPropertyOptional({
    type: () => [ImportOrderItemDto],
    minItems: 1,
    maxItems: 500,
    description: 'Replaces all draft lines when provided',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ArrayUnique((item: ImportOrderItemDto) =>
    typeof item?.productId === 'string' ? item.productId.toLowerCase() : item?.productId,
  )
  @ValidateNested({ each: true })
  @Type(() => ImportOrderItemDto)
  items?: ImportOrderItemDto[];
}
