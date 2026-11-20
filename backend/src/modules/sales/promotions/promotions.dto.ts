import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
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
  @ValidateIf((_object, value) => value !== undefined)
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
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  minOrderAmount?: string;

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
    'minOrderAmount',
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
