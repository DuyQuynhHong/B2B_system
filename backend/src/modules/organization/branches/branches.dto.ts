import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

export class CreateBranchDto {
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

  @ApiPropertyOptional({ maxLength: 30, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;
}

export class UpdateBranchDto extends PartialType(
  PickType(CreateBranchDto, ['code', 'name', 'address', 'phone'] as const),
  { skipNullProperties: false },
) {}

export { EntityStatusUpdateDto as UpdateBranchStatusDto } from '../../../common/dto/action.dto.js';
