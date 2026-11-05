import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { trimString } from '../../shared/transforms/trim-string.transform.js';
import { PRODUCT_PRICE_PATTERN } from '../constants/product-price.pattern.js';

export class UpdateProductDto {
  @ApiPropertyOptional({ maxLength: 200 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID('4')
  categoryId?: string;

  @ApiPropertyOptional({ maxLength: 32 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  unit?: string;

  @ApiPropertyOptional({ type: String, example: '123.4500' })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(PRODUCT_PRICE_PATTERN, {
    message:
      '$property must be a non-negative decimal string with at most 15 integer digits and 4 decimal places',
  })
  basePrice?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  description?: string | null;
}
