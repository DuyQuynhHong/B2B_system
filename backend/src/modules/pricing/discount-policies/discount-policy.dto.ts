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
} from 'class-validator';
import { discount_type, policy_status } from '../../../../generated/prisma/enums.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class DiscountPolicyFieldsDto {
  @ApiProperty({ maxLength: 150 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiProperty({ enum: discount_type })
  @IsEnum(discount_type)
  discountType!: discount_type;

  @ApiProperty({ type: String, example: '10.0000' })
  @IsString()
  @Matches(MONEY_PATTERN, { message: MONEY_MESSAGE })
  discountValue!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Matches(QUANTITY_PATTERN, { message: QUANTITY_MESSAGE })
  minQuantity?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Matches(QUANTITY_PATTERN, { message: QUANTITY_MESSAGE })
  maxQuantity?: string | null;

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
  customerGroupId?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID('4')
  productId?: string | null;
}

export class CreateDiscountPolicyDto extends DiscountPolicyFieldsDto {}

export class UpdateDiscountPolicyDto extends PartialType(DiscountPolicyFieldsDto, {
  skipNullProperties: false,
}) {}

export class DiscountPolicyStatusDto {
  @ApiProperty({ enum: policy_status })
  @IsEnum(policy_status)
  status!: policy_status;
}

export class ListDiscountPoliciesQueryDto {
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
  customerGroupId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  productId?: string;

  @ApiPropertyOptional({ type: String, format: 'date' })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  @IsDateString({ strict: true })
  activeOn?: string;
}
