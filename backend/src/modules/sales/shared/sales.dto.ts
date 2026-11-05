import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
import {
  IsCalendarDate,
  IsPositiveQuantity,
  PageQueryDto,
  trimInput,
} from '../../../common/request-validation.js';

export const IsMoney = () =>
  applyDecorators(
    IsString(),
    Matches(/^\d{1,15}(?:\.\d{1,4})?$/, {
      message:
        '$property must be a nonnegative decimal string with at most 15 integer digits and 4 decimal places',
    }),
  );

export const IsPercent = () =>
  applyDecorators(
    IsString(),
    Matches(/^(?:\d{1,2}(?:\.\d{1,2})?|100(?:\.0{1,2})?)$/, {
      message: '$property must be a decimal string from 0 to 100 with at most 2 decimal places',
    }),
  );

export class ReasonDto {
  @ApiProperty({ maxLength: 1000 })
  @Transform(trimInput)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason!: string;
}

export class PricedItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  productId!: string;

  @ApiProperty({ type: String, example: '5.000' })
  @IsPositiveQuantity()
  quantity!: string;

  @ApiPropertyOptional({ type: String, example: '5.00' })
  @ValidateIf((_o, value) => value !== undefined)
  @IsPercent()
  discountPercent?: string;

  @ApiPropertyOptional({ type: String, example: '8.00' })
  @ValidateIf((_o, value) => value !== undefined)
  @IsPercent()
  taxPercent?: string;
}

export class SalesDocumentQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MaxLength(200)
  keyword?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsCalendarDate()
  fromDate?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsCalendarDate()
  toDate?: string;
}
