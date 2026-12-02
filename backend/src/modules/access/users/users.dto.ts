import { ApiProperty, ApiPropertyOptional, OmitType, PartialType, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const GENDERS = ['MALE', 'FEMALE', 'OTHER'] as const;

export class UserProfileDto {
  @ApiProperty({ maxLength: 100, type: 'string' })
  @IsString()
  @MaxLength(100)
  @IsNotEmpty()
  firstName!: string;

  @ApiProperty({ maxLength: 100, type: 'string' })
  @IsString()
  @MaxLength(100)
  @IsNotEmpty()
  lastName!: string;

  @ApiProperty({ format: 'date', type: 'string' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString()
  dob!: string;

  @ApiProperty({ maxLength: 10000, type: 'string' })
  @IsString()
  @MaxLength(10000)
  @IsNotEmpty()
  address!: string;

  @ApiProperty({ enum: GENDERS, type: 'string' })
  @IsIn(GENDERS)
  gender!: (typeof GENDERS)[number];
}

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

  @ApiProperty({ maxLength: 30, type: 'string' })
  @IsString()
  @MaxLength(30)
  @IsNotEmpty()
  phoneNumber!: string;

  @ApiProperty({ maxLength: 254, type: 'string' })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  roleId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  branchId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  warehouseId?: string | null;

  @ApiProperty({ maxLength: 100, type: 'string' })
  @IsString()
  @MaxLength(100)
  @IsNotEmpty()
  firstName!: string;

  @ApiProperty({ maxLength: 100, type: 'string' })
  @IsString()
  @MaxLength(100)
  @IsNotEmpty()
  lastName!: string;

  @ApiProperty({ format: 'date', type: 'string' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  hireDate!: string;

  @ApiProperty({ type: UserProfileDto })
  @Type(() => UserProfileDto)
  @ValidateNested()
  profile!: UserProfileDto;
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
    description: 'Branch scope for the new role; MANAGER always has whole-chain scope',
  })
  @IsOptional()
  @IsUUID()
  branchId?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: 'string' })
  @IsOptional()
  @IsUUID()
  warehouseId?: string | null;
}

export class UpdateUserProfileDto extends PartialType(
  OmitType(UserProfileDto, ['dob', 'address'] as const),
  {
    skipNullProperties: false,
  },
) {
  @ApiPropertyOptional({ format: 'date', nullable: true, type: 'string' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dob?: string | null;

  @ApiPropertyOptional({ maxLength: 10000, nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  address?: string | null;
}

export class UpdateUserDto extends PartialType(
  PickType(CreateUserDto, [
    'username',
    'phoneNumber',
    'email',
    'roleId',
    'branchId',
    'warehouseId',
    'firstName',
    'lastName',
    'hireDate',
  ] as const),
  { skipNullProperties: false },
) {
  @ApiPropertyOptional({ type: UpdateUserProfileDto })
  @IsOptional()
  @Type(() => UpdateUserProfileDto)
  @ValidateNested()
  profile?: UpdateUserProfileDto;
}

export class AssignLocationManagerDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  userId!: string;
}

export { EntityStatusUpdateDto as UpdateUserStatusDto } from '../../../common/dto/action.dto.js';
