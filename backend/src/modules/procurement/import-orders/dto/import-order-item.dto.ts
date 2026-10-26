import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUUID, Matches } from 'class-validator';
import { QUANTITY_PATTERN, UNIT_PRICE_PATTERN } from './import-order-fields.js';

export class ImportOrderItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  productId!: string;

  @ApiProperty({ type: String, example: '10.125', description: 'Positive decimal, at most 15 integer and 3 fractional digits' })
  @IsString()
  @Matches(QUANTITY_PATTERN)
  quantity!: string;

  @ApiProperty({ type: String, example: '12000.5000', description: 'Non-negative decimal, at most 15 integer and 4 fractional digits' })
  @IsString()
  @Matches(UNIT_PRICE_PATTERN)
  unitPrice!: string;
}
