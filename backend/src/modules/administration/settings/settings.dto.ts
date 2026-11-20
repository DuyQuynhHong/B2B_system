import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { IsDecimalAmount } from '../../../common/dto/validation.decorators.js';

export class UpdateInventorySettingsDto {
  @ApiPropertyOptional({ type: 'boolean' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  allowNegativeStock?: boolean;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  defaultWarehouseId?: string | null;
}

export class UpdateBusinessSettingsDto {
  @ApiPropertyOptional({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  defaultTaxRate?: string;

  @ApiPropertyOptional({ type: 'boolean' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  allowNegativeStock?: boolean;

  @ApiPropertyOptional({ maxLength: 20, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(20)
  invoicePrefix?: string;

  @ApiPropertyOptional({ maxLength: 20, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(20)
  orderPrefix?: string;

  @ApiPropertyOptional({ maxLength: 3, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiPropertyOptional({ maxLength: 100, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(100)
  timezone?: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  defaultWarehouseId?: string | null;
}

export class UpdateOrderSettingsDto {
  @ApiPropertyOptional({ maxLength: 20, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(20)
  invoicePrefix?: string;

  @ApiPropertyOptional({ maxLength: 20, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(20)
  orderPrefix?: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  defaultWarehouseId?: string | null;
}

export class UpdateTaxSettingsDto {
  @ApiPropertyOptional({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  defaultTaxRate?: string;
}
