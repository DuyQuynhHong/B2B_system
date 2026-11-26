import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import * as Enums from '../../../../generated/prisma/enums.js';
import * as Lines from '../../../common/dto/document-lines.dto.js';
import { IsDecimalAmount } from '../../../common/dto/validation.decorators.js';

export class CreatePosOrderDto {
  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  warehouseId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  customerId?: string | null;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @ApiPropertyOptional({ type: () => Lines.OrderLineDto, isArray: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Lines.OrderLineDto)
  items?: Lines.OrderLineDto[];

  @ApiPropertyOptional({ maxLength: 50, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiPropertyOptional({ enum: ['PERCENTAGE', 'FIXED_AMOUNT'], nullable: true, type: 'string' })
  @IsOptional()
  @IsEnum(Enums.DiscountType)
  discountType?: Enums.DiscountType | null;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  discountValue?: string;
}

export class ApplyPosPromotionDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  promotionId!: string;
}

export class CheckoutPosOrderDto extends CreatePosOrderDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  requestId!: string;

  @ApiProperty({ type: 'string' })
  @IsDecimalAmount()
  expectedTotal!: string;

  @ApiProperty({ type: 'string' })
  @IsDecimalAmount()
  receivedAmount!: string;

  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @IsOptional()
  @IsUUID()
  promotionId?: string;

  @ApiPropertyOptional({ type: [String], maxItems: 2 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  promotionIds?: string[];
}

export class PayosPosOrderDto extends OmitType(CheckoutPosOrderDto, ['receivedAmount'] as const) {}

export class PreviewPosVouchersDto extends CreatePosOrderDto {
  @ApiPropertyOptional({ type: [String], maxItems: 2 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  promotionIds?: string[];
}

export class ChangePosLocationDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  branchId!: string;

  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  warehouseId!: string;
}

export class SetPosCustomerDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  customerId!: string;
}

export class SetPosDiscountDto {
  @ApiProperty({ enum: ['PERCENTAGE', 'FIXED_AMOUNT'], type: 'string' })
  @IsEnum(Enums.DiscountType)
  discountType!: Enums.DiscountType;

  @ApiProperty({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @IsDecimalAmount()
  discountValue!: string;
}

export class AddPosItemDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  productId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  comboId?: string | null;

  @ApiProperty({ type: 'string' })
  @IsDecimalAmount()
  quantity!: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  unitPrice?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  discountAmount?: string;
}

export class PayPosOrderDto {
  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  method?: string;

  @ApiPropertyOptional({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  amount?: string;

  @ApiPropertyOptional({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  receivedAmount?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  referenceNo?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  idempotencyKey?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  expectedTotal?: string;
}

export class UpdatePosItemDto {
  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  quantity?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  unitPrice?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  discountAmount?: string;
}

export {
  EmptyActionDto as CalculatePosOrderDto,
  OptionalReasonDto as CancelPosOrderDto,
  EmptyActionDto as RemovePosItemDto,
  EmptyActionDto as RemovePosPromotionDto,
} from '../../../common/dto/action.dto.js';
