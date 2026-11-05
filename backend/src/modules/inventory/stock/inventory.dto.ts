import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { inventory_transaction_type } from '../../../../generated/prisma/enums.js';
import {
  IsPositiveQuantity,
  PageQueryDto,
  trimInput,
  uuidKey,
} from '../../../common/request-validation.js';

export class InventoryQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MaxLength(200)
  keyword?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  categoryId?: string;

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'true selects products with available quantity <= 0, including products without a stock row',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  lowStock?: boolean;
}

export class AvailabilityItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  productId!: string;

  @ApiProperty({ type: String, example: '5.000' })
  @IsPositiveQuantity()
  quantity!: string;
}

export class AvailabilityDto {
  @ApiProperty({ type: () => [AvailabilityItemDto], minItems: 1, maxItems: 500 })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsObject({ each: true })
  @ArrayUnique(uuidKey)
  @ValidateNested({ each: true })
  @Type(() => AvailabilityItemDto)
  items!: AvailabilityItemDto[];
}

export class InventoryTransactionsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  productId?: string;

  @ApiPropertyOptional({ enum: inventory_transaction_type })
  @IsOptional()
  @IsEnum(inventory_transaction_type)
  type?: inventory_transaction_type;

  @ApiPropertyOptional({ maxLength: 50 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MaxLength(50)
  referenceType?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  referenceId?: string;

  @ApiPropertyOptional({
    description: 'ISO date or datetime; calendar date bounds include the whole UTC day',
  })
  @IsOptional()
  @Matches(
    /^(?!0000)\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/,
    {
      message: '$property must be a calendar date or an ISO timestamp with seconds and a timezone',
    },
  )
  @IsDateString({ strict: true })
  @MaxLength(35)
  from?: string;

  @ApiPropertyOptional({
    description: 'ISO date or datetime; calendar date bounds include the whole UTC day',
  })
  @IsOptional()
  @Matches(
    /^(?!0000)\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/,
    {
      message: '$property must be a calendar date or an ISO timestamp with seconds and a timezone',
    },
  )
  @IsDateString({ strict: true })
  @MaxLength(35)
  to?: string;
}
