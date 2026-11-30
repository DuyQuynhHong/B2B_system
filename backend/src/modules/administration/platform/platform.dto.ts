import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import * as Enums from '../../../../generated/prisma/enums.js';
import { IsDecimalAmount } from '../../../common/dto/validation.decorators.js';

export class CreatePlatformSubscriptionPlanDto {
  @ApiProperty({ maxLength: 50, type: 'string' })
  @IsString()
  @MaxLength(50)
  code!: string;

  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @MaxLength(200)
  name!: string;

  @ApiProperty({ enum: ['MONTHLY', 'YEARLY'], type: 'string' })
  @IsEnum(Enums.BillingCycle)
  billingCycle!: Enums.BillingCycle;

  @ApiProperty({ type: 'string' })
  @IsDecimalAmount()
  price!: string;

  @ApiPropertyOptional({ maxLength: 3, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiProperty({ type: 'integer' })
  @IsInt()
  @Min(-1)
  maxBranches!: number;

  @ApiProperty({ type: 'integer' })
  @IsInt()
  @Min(-1)
  maxWarehouses!: number;

  @ApiProperty({ type: 'integer' })
  @IsInt()
  @Min(-1)
  maxProducts!: number;

  @ApiProperty({ type: 'integer' })
  @IsInt()
  @Min(-1)
  maxEmployees!: number;

  @ApiPropertyOptional({ type: 'array', items: { type: 'string' } })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  featureCodes?: string[];
}

export class ConfirmSubscriptionPaymentDto {
  @ApiPropertyOptional({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  amount?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  referenceNo?: string;
}

export class UpdatePlatformSubscriptionPlanDto extends PartialType(
  PickType(CreatePlatformSubscriptionPlanDto, [
    'code',
    'name',
    'billingCycle',
    'price',
    'currency',
    'maxBranches',
    'maxWarehouses',
    'maxProducts',
    'maxEmployees',
    'featureCodes',
  ] as const),
  { skipNullProperties: false },
) {}

export {
  OptionalReasonDto as RejectSubscriptionPaymentDto,
  EntityStatusUpdateDto as UpdatePlatformBusinessStatusDto,
  EntityStatusUpdateDto as UpdatePlatformSubscriptionPlanStatusDto,
} from '../../../common/dto/action.dto.js';
