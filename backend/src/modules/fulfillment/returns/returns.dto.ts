import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsNotEmpty,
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

export class CreateReturnDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  orderId!: string;

  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  warehouseId?: string;

  @ApiProperty({ type: 'string' })
  @IsString()
  @MaxLength(2000)
  @IsNotEmpty()
  reason!: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @ApiPropertyOptional({ type: () => Lines.ReturnLineDto, isArray: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Lines.ReturnLineDto)
  items?: Lines.ReturnLineDto[];
}

export class RefundReturnDto {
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
  method?: string;

  @ApiProperty({ type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  idempotencyKey!: string;
}

export class AddReturnItemDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  orderItemId!: string;

  @ApiProperty({ type: 'string' })
  @IsDecimalAmount()
  quantity!: string;

  @ApiProperty({ enum: ['RESALABLE', 'DAMAGED', 'DEFECTIVE', 'OTHER'], type: 'string' })
  @IsEnum(Enums.ReturnCondition)
  condition!: Enums.ReturnCondition;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class UpdateReturnDto extends PartialType(
  PickType(CreateReturnDto, ['warehouseId', 'reason', 'note'] as const),
  { skipNullProperties: false },
) {}

export class UpdateReturnItemDto {
  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  quantity?: string;

  @ApiPropertyOptional({ enum: ['RESALABLE', 'DAMAGED', 'DEFECTIVE', 'OTHER'], type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.ReturnCondition)
  condition?: Enums.ReturnCondition;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export {
  OptionalReasonDto as CancelReturnDto,
  EmptyActionDto as CompleteReturnDto,
  EmptyActionDto as ConfirmReturnDto,
  EmptyActionDto as ReceiveReturnDto,
  EmptyActionDto as RemoveReturnItemDto,
} from '../../../common/dto/action.dto.js';
