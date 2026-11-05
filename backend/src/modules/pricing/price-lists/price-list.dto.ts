import {
  QUANTITY_PATTERN,
  QUANTITY_MESSAGE,
  MONEY_PATTERN,
  MONEY_MESSAGE,
  DATE_PATTERN,
  DATE_MESSAGE,
} from '../pricing-fields.js';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { policy_status } from '../../../../generated/prisma/enums.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class PriceListItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  productId!: string;

  @ApiProperty({ type: String, example: '125000.0000' })
  @IsString()
  @Matches(MONEY_PATTERN, { message: MONEY_MESSAGE })
  price!: string;

  @ApiPropertyOptional({ type: String, default: '1', example: '10.000' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @Matches(QUANTITY_PATTERN, { message: QUANTITY_MESSAGE })
  minQuantity?: string;
}

export class ReplacePriceListItemsDto {
  @ApiProperty({ type: () => [PriceListItemDto], minItems: 1, maxItems: 500 })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PriceListItemDto)
  items!: PriceListItemDto[];
}

class PriceListFieldsDto {
  @ApiProperty({ maxLength: 150 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiProperty({ type: String, format: 'date' })
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  @IsDateString({ strict: true })
  startDate!: string;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  @IsDateString({ strict: true })
  endDate?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID('4')
  customerId?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID('4')
  customerGroupId?: string | null;
}

export class CreatePriceListDto extends PriceListFieldsDto {
  @ApiProperty({ type: () => [PriceListItemDto], minItems: 1, maxItems: 500 })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PriceListItemDto)
  items!: PriceListItemDto[];
}

export class UpdatePriceListDto extends PartialType(PriceListFieldsDto, {
  skipNullProperties: false,
}) {}

export class PriceListStatusDto {
  @ApiProperty({ enum: policy_status })
  @IsEnum(policy_status)
  status!: policy_status;
}

export class ListPriceListsQueryDto {
  @ApiPropertyOptional({ type: Number, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page = 1;

  @ApiPropertyOptional({ type: Number, default: 20 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ maxLength: 150 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  keyword?: string;

  @ApiPropertyOptional({ enum: policy_status })
  @IsOptional()
  @IsEnum(policy_status)
  status?: policy_status;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  customerId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  customerGroupId?: string;

  @ApiPropertyOptional({ type: String, format: 'date' })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  @IsDateString({ strict: true })
  activeOn?: string;
}
