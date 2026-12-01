import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
  PartialType,
  PickType,
} from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateRoleDto {
  @ApiPropertyOptional({ maxLength: 50, type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(50)
  code?: string;

  @ApiProperty({ maxLength: 100, type: 'string' })
  @IsString()
  @MaxLength(100)
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;
}

export class SetRolePermissionsDto {
  @ApiPropertyOptional({ type: 'array', items: { type: 'string' } })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  permissionIds?: string[];

  @ApiPropertyOptional({ type: 'array', items: { type: 'string' } })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  permissionCodes?: string[];
}

export class UpdateRoleDto extends IntersectionType(
  PartialType(PickType(CreateRoleDto, ['code', 'name', 'description'] as const), {
    skipNullProperties: false,
  }),
  PickType(SetRolePermissionsDto, ['permissionCodes'] as const),
) {}

export { EntityStatusUpdateDto as UpdateRoleStatusDto } from '../../../common/dto/action.dto.js';
