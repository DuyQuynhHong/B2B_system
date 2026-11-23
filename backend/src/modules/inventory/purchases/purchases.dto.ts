import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import * as Lines from '../../../common/dto/document-lines.dto.js';
import { IsDecimalAmount } from '../../../common/dto/validation.decorators.js';

export class CreatePurchaseDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  supplierId!: string;

  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  warehouseId!: string;

  @ApiPropertyOptional({ format: 'date', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true })
  purchaseDate?: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @ApiPropertyOptional({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  discountAmount?: string;

  @ApiPropertyOptional({ type: () => Lines.PurchaseLineDto, isArray: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Lines.PurchaseLineDto)
  items?: Lines.PurchaseLineDto[];

  @ApiPropertyOptional({ maxLength: 50, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(50)
  code?: string;
}

export class AddPurchaseItemDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  productId!: string;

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

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  taxRate?: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class UpdatePurchaseDto {
  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  warehouseId?: string;

  @ApiPropertyOptional({ format: 'date', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true })
  purchaseDate?: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @ApiPropertyOptional({
    description: 'Exact decimal string; money 4 and quantity 3 decimal places',
    type: 'string',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  discountAmount?: string;

  @ApiPropertyOptional({ type: () => Lines.PurchaseLineDto, isArray: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Lines.PurchaseLineDto)
  items?: Lines.PurchaseLineDto[];

  @ApiPropertyOptional({ type: 'integer' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(0)
  version?: number;
}

export class UpdatePurchaseItemDto {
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

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  taxRate?: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class ReceivePurchaseDto {
  @ApiProperty({ type: () => ReceivePurchaseLineDto, isArray: true })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ReceivePurchaseLineDto)
  items!: ReceivePurchaseLineDto[];
}

export class ReceivePurchaseLineDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  itemId!: string;

  @ApiProperty({ type: 'string' })
  @IsDecimalAmount()
  quantity!: string;
}

export class CompletePurchaseDto extends ReceivePurchaseDto {}

export {
  EmptyActionDto as CalculatePurchaseDto,
  CancelWithRestockDto as CancelPurchaseDto,
  EmptyActionDto as ConfirmPurchaseDto,
  EmptyActionDto as RemovePurchaseItemDto,
} from '../../../common/dto/action.dto.js';
