import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { user_role } from '../../../../../generated/prisma/enums.js';

const trim = ({ value }: TransformFnParams) => typeof value === 'string' ? value.trim() : value;

export class UpdateUserDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MinLength(2) @MaxLength(120) fullName?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsEmail() @MaxLength(255) email?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_object, value) => value !== null)
  @IsString() @MaxLength(20) phone?: string | null;
  @ApiPropertyOptional({ enum: user_role }) @IsOptional() @IsEnum(user_role) role?: user_role;
}
