import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import * as Enums from '../../../generated/prisma/enums.js';
import { IsDecimalAmount } from './validation.decorators.js';

export class OrderLineDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  productId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  comboId?: string | null;

  @ApiProperty({})
  @IsDecimalAmount()
  quantity!: string;

  @ApiPropertyOptional({})
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  unitPrice?: string;

  @ApiPropertyOptional({})
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  discountAmount?: string;
}

export class PurchaseLineDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  productId!: string;

  @ApiProperty({})
  @IsDecimalAmount()
  quantity!: string;

  @ApiPropertyOptional({})
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  unitPrice?: string;

  @ApiPropertyOptional({})
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  discountAmount?: string;

  @ApiPropertyOptional({})
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  taxRate?: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class TransferLineDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  productId!: string;

  @ApiProperty({})
  @IsDecimalAmount()
  quantity!: string;

  @ApiPropertyOptional({ type: 'string' })
  @IsOptional()
  @IsDecimalAmount()
  unitPrice?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class AdjustmentLineDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  productId!: string;

  @ApiProperty({})
  @IsDecimalAmount()
  actualQuantity!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class ReturnLineDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  orderItemId!: string;

  @ApiProperty({})
  @IsDecimalAmount()
  quantity!: string;

  @ApiProperty({ enum: ['RESALABLE', 'DAMAGED', 'DEFECTIVE', 'OTHER'] })
  @IsEnum(Enums.ReturnCondition)
  condition!: Enums.ReturnCondition;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class ComboLineDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  productId!: string;

  @ApiProperty({})
  @IsDecimalAmount()
  quantity!: string;
}
