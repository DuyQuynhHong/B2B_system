import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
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
  @ApiPropertyOptional({ enum: ['OUTBOUND', 'INBOUND'], default: 'OUTBOUND' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['OUTBOUND', 'INBOUND'])
  kind?: 'OUTBOUND' | 'INBOUND';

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

export class AddStockTransferItemDto extends Lines.TransferLineDto {}

export class UpdateStockTransferDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  finalize?: boolean;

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
  @IsOptional()
  @IsDecimalAmount()
  unitPrice?: string;

  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  quantity?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class ReturnStockTransferDto {
  @ApiProperty({ type: 'string', maxLength: 2000 })
  @IsString()
  @MaxLength(2000)
  note!: string;
}

export {
  CancelWithRestockDto as CancelStockTransferDto,
  EmptyActionDto as CheckStockTransferDto,
  EmptyActionDto as ReceiveStockTransferDto,
  EmptyActionDto as RemoveStockTransferItemDto,
  EmptyActionDto as SendStockTransferDto,
  EmptyActionDto as OpenStockTransferDto,
} from '../../../common/dto/action.dto.js';
