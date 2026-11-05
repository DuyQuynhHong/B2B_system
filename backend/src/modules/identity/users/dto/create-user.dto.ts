import { IsAccountPassword } from '../../common/account-password.decorator.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { user_role } from '../../../../../generated/prisma/enums.js';

const trim = ({ value }: TransformFnParams) => (typeof value === 'string' ? value.trim() : value);
const nullableTrim = ({ value }: TransformFnParams) =>
  typeof value === 'string' ? value.trim() || null : value;

export class CreateUserDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  @Matches(/^[A-Za-z0-9._-]+$/, {
    message: '$property may contain only letters, numbers, dots, underscores and hyphens',
  })
  username!: string;

  @ApiProperty({ format: 'password', minLength: 12, maxLength: 128 })
  @IsAccountPassword()
  password!: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @ApiProperty()
  @Transform(trim)
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 20, example: '0912345678' })
  @IsOptional()
  @Transform(nullableTrim)
  @IsString()
  @IsPhoneNumber('VN')
  @MaxLength(20)
  phone?: string | null;

  @ApiProperty({ enum: user_role })
  @IsEnum(user_role)
  role!: user_role;
}
