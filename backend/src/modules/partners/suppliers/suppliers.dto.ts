import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

export class CreateSupplierDto {
  @ApiPropertyOptional({ maxLength: 50, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiProperty({ maxLength: 250, type: 'string' })
  @IsString()
  @MaxLength(250)
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ maxLength: 50, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  taxCode?: string | null;

  @ApiPropertyOptional({ maxLength: 30, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @ApiPropertyOptional({ maxLength: 254, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string | null;
}

export class UpdateSupplierDto extends PartialType(
  PickType(CreateSupplierDto, ['code', 'name', 'taxCode', 'phone', 'email', 'address'] as const),
  { skipNullProperties: false },
) {}

export { EntityStatusUpdateDto as UpdateSupplierStatusDto } from '../../../common/dto/action.dto.js';
