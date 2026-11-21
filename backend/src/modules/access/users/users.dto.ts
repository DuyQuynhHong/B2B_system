import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateUserDto {
  @ApiProperty({ maxLength: 100, type: 'string' })
  @IsString()
  @MaxLength(100)
  @IsNotEmpty()
  username!: string;

  @ApiProperty({ type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  @Length(12, 128)
  password!: string;

  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  fullName!: string;

  @ApiPropertyOptional({ maxLength: 254, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ maxLength: 30, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  branchId?: string | null;

  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  roleId!: string;
}

export class ResetUserPasswordDto {
  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  @Length(12, 128)
  newPassword?: string;
}

export class MoveUserToBranchDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  branchId?: string | null;
}

export class ChangeUserRoleDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  roleId!: string;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Branch scope for the new role; OWNER always has business-wide scope',
  })
  @IsOptional()
  @IsUUID()
  branchId?: string | null;
}

export class UpdateUserDto extends PartialType(
  PickType(CreateUserDto, ['username', 'fullName', 'email', 'phone'] as const),
  { skipNullProperties: false },
) {}

export { EntityStatusUpdateDto as UpdateUserStatusDto } from '../../../common/dto/action.dto.js';
