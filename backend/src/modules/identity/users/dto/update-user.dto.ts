import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsEmail, IsEnum, IsOptional, IsPhoneNumber, IsString, MaxLength, MinLength } from 'class-validator';
import { user_role } from '../../../../../generated/prisma/enums.js';

const trim = ({ value }: TransformFnParams) => typeof value === 'string' ? value.trim() : value;
const nullableTrim = ({ value }: TransformFnParams) => typeof value === 'string' ? value.trim() || null : value;

export class UpdateUserDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MinLength(2) @MaxLength(120) fullName?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsEmail() @MaxLength(255) email?: string;
  @ApiPropertyOptional({ nullable: true, maxLength: 20, example: '0912345678' })
  @IsOptional() @Transform(nullableTrim) @IsString() @IsPhoneNumber('VN') @MaxLength(20) phone?: string | null;
  @ApiPropertyOptional({ enum: user_role }) @IsOptional() @IsEnum(user_role) role?: user_role;
}
