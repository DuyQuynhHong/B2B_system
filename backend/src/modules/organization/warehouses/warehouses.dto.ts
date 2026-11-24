import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsUUID, ValidateIf } from 'class-validator';
import { LocationDto } from '../location.dto.js';

export class CreateWarehouseDto extends LocationDto {
  @ApiPropertyOptional({ type: 'boolean' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isDamagedWarehouse?: boolean;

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

export class UpdateWarehouseDto extends PartialType(CreateWarehouseDto, {
  skipNullProperties: false,
}) {}

export { EntityStatusUpdateDto as UpdateWarehouseStatusDto } from '../../../common/dto/action.dto.js';
