import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { IsDecimalAmount } from '../../../common/dto/validation.decorators.js';

export class CreateSettlementDto {
  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ format: 'date-time', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true })
  periodStart?: string;

  @ApiPropertyOptional({ format: 'date-time', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true })
  periodEnd?: string;

  @ApiPropertyOptional({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  openingCash?: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @ApiPropertyOptional({ maxLength: 50, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(50)
  code?: string;
}

export class CloseSettlementDto {
  @ApiProperty({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @IsDecimalAmount()
  actualCash!: string;

  @ApiPropertyOptional({ format: 'date-time', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true })
  periodEnd?: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}
