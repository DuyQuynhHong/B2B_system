import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { trimString } from '../../shared/transforms/trim-string.transform.js';
import { PRODUCT_PRICE_PATTERN } from '../constants/product-price.pattern.js';

export class CreateProductDto {
  @ApiProperty({ maxLength: 30 })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code!: string;

  @ApiProperty({ maxLength: 200 })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  categoryId!: string;

  @ApiProperty({ maxLength: 32 })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  unit!: string;

  @ApiProperty({
    type: String,
    example: '123.4500',
    description: 'Non-negative decimal, at most 4 fractional digits.',
  })
  @IsString()
  @Matches(PRODUCT_PRICE_PATTERN, {
    message:
      '$property must be a non-negative decimal string with at most 15 integer digits and 4 decimal places',
  })
  basePrice!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  description?: string | null;
}
