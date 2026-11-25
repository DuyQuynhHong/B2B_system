import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ArrayUnique,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import * as Enums from '../../../../generated/prisma/enums.js';
import { IsDecimalAmount } from '../../../common/dto/validation.decorators.js';

export class CalculatePromotionDto {
  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  promotionId?: string;

  @ApiPropertyOptional({ type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  subtotal?: string;
}

export class CreatePromotionDto {
  @ApiPropertyOptional({ maxLength: 50, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ enum: ['PERCENTAGE', 'FIXED_AMOUNT'], type: 'string' })
  @IsEnum(Enums.DiscountType)
  discountType!: Enums.DiscountType;

  @ApiProperty({ type: 'string' })
  @IsDecimalAmount()
  discountValue!: string;

  @ApiPropertyOptional({ type: 'string' })
  @IsOptional()
  @IsDecimalAmount()
  maxDiscountAmount?: string | null;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  minOrderAmount?: string;

  @ApiPropertyOptional({ enum: ['ALL', 'CATEGORY', 'PRODUCT'], type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.PromotionScope)
  scope?: Enums.PromotionScope;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  branchId?: string | null;

  @ApiPropertyOptional({ items: { format: 'uuid', type: 'string' }, type: 'array' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  branchIds?: string[];

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  categoryIds?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  productIds?: string[];

  @ApiPropertyOptional({ type: 'boolean' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  allowStacking?: boolean;

  @ApiPropertyOptional({ minimum: 1, nullable: true, type: 'integer' })
  @IsOptional()
  @IsInt()
  @Min(1)
  usageLimit?: number | null;

  @ApiPropertyOptional({ minimum: 1, nullable: true, type: 'integer' })
  @IsOptional()
  @IsInt()
  @Min(1)
  perCustomerLimit?: number | null;

  @ApiProperty({ format: 'date-time', type: 'string' })
  @IsDateString({ strict: true })
  startAt!: string;

  @ApiProperty({ format: 'date-time', type: 'string' })
  @IsDateString({ strict: true })
  endAt!: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;
}

export class UpdatePromotionDto extends PartialType(
  PickType(CreatePromotionDto, [
    'code',
    'name',
    'discountType',
    'discountValue',
    'maxDiscountAmount',
    'minOrderAmount',
    'scope',
    'branchId',
    'branchIds',
    'categoryId',
    'categoryIds',
    'productIds',
    'allowStacking',
    'usageLimit',
    'perCustomerLimit',
    'startAt',
    'endAt',
    'description',
  ] as const),
  { skipNullProperties: false },
) {}

export {
  EmptyActionDto as ActivatePromotionDto,
  EmptyActionDto as DeactivatePromotionDto,
} from '../../../common/dto/action.dto.js';
