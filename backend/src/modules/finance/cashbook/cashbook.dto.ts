import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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

export class CreateCashExpenseDto {
  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  branchId?: string;

  @ApiProperty({ maxLength: 100, type: 'string' })
  @IsString()
  @MaxLength(100)
  @IsNotEmpty()
  category!: string;

  @ApiProperty({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @IsDecimalAmount()
  amount!: string;

  @ApiProperty({ enum: ['CASH', 'BANK_TRANSFER', 'CARD', 'E_WALLET', 'OTHER'], type: 'string' })
  @IsEnum(Enums.PaymentMethod)
  method!: Enums.PaymentMethod;

  @ApiPropertyOptional({ format: 'date-time', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true })
  occurredAt?: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  idempotencyKey!: string;
}

export class CreateCashIncomeDto {
  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  branchId?: string;

  @ApiProperty({ maxLength: 100, type: 'string' })
  @IsString()
  @MaxLength(100)
  @IsNotEmpty()
  category!: string;

  @ApiProperty({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @IsDecimalAmount()
  amount!: string;

  @ApiProperty({ enum: ['CASH', 'BANK_TRANSFER', 'CARD', 'E_WALLET', 'OTHER'], type: 'string' })
  @IsEnum(Enums.PaymentMethod)
  method!: Enums.PaymentMethod;

  @ApiPropertyOptional({ format: 'date-time', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true })
  occurredAt?: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  idempotencyKey!: string;
}

export class UpdateCashbookEntryDto {
  @ApiPropertyOptional({ maxLength: 100, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export { OptionalReasonDto as CancelCashbookEntryDto } from '../../../common/dto/action.dto.js';
