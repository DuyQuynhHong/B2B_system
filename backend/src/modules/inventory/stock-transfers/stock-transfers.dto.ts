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

export class CreateStockTransferDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  sourceWarehouseId!: string;

  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  targetWarehouseId!: string;

  @ApiPropertyOptional({ format: 'date', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true })
  transferDate?: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @ApiPropertyOptional({ type: () => Lines.TransferLineDto, isArray: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Lines.TransferLineDto)
  items?: Lines.TransferLineDto[];
}

export class AddStockTransferItemDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ type: 'string' })
  @IsDecimalAmount()
  quantity!: string;
}

export class UpdateStockTransferDto {
  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  sourceWarehouseId?: string;

  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  targetWarehouseId?: string;

  @ApiPropertyOptional({ format: 'date', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true })
  transferDate?: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @ApiPropertyOptional({ type: () => Lines.TransferLineDto, isArray: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Lines.TransferLineDto)
  items?: Lines.TransferLineDto[];

  @ApiPropertyOptional({ type: 'integer' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(0)
  version?: number;
}

export class UpdateStockTransferItemDto {
  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  quantity?: string;
}

export {
  CancelWithRestockDto as CancelStockTransferDto,
  EmptyActionDto as CheckStockTransferDto,
  EmptyActionDto as ReceiveStockTransferDto,
  EmptyActionDto as RemoveStockTransferItemDto,
  EmptyActionDto as SendStockTransferDto,
} from '../../../common/dto/action.dto.js';
