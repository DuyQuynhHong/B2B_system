import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';

export class CreateWarehouseDto {
  @ApiPropertyOptional({ maxLength: 50, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  branchId?: string | null;
}

export class MoveWarehouseToBranchDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  branchId!: string;
}

export class UpdateWarehouseDto extends PartialType(
  PickType(CreateWarehouseDto, ['code', 'name', 'address', 'branchId'] as const),
  { skipNullProperties: false },
) {}

export { EntityStatusUpdateDto as UpdateWarehouseStatusDto } from '../../../common/dto/action.dto.js';
