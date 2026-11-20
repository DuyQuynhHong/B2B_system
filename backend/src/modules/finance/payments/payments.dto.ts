import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import * as Enums from '../../../../generated/prisma/enums.js';
import { IsDecimalAmount } from '../../../common/dto/validation.decorators.js';

export class AddOrderPaymentDto {
  @ApiProperty({ enum: ['CASH', 'BANK_TRANSFER', 'CARD', 'E_WALLET', 'OTHER'], type: 'string' })
  @IsEnum(Enums.PaymentMethod)
  method!: Enums.PaymentMethod;

  @ApiPropertyOptional({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  amount?: string;

  @ApiPropertyOptional({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    nullable: true,
    type: 'string',
  })
  @IsOptional()
  @IsDecimalAmount()
  receivedAmount?: string | null;

  @ApiPropertyOptional({ maxLength: 200, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  referenceNo?: string | null;

  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @MaxLength(200)
  idempotencyKey!: string;
}

export class CancelPaymentDto {
  @ApiProperty({ type: 'string' })
  @IsString()
  @MaxLength(2000)
  @IsNotEmpty()
  reason!: string;

  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  idempotencyKey!: string;
}
