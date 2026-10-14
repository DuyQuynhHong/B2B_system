import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { user_role, user_status } from '../../../../../generated/prisma/enums.js';

const trim = ({ value }: TransformFnParams) => typeof value === 'string' ? value.trim() : value;

export class ListUsersQueryDto {
  @ApiPropertyOptional({ default: 1 }) @Type(() => Number) @IsInt() @Min(1) page = 1;
  @ApiPropertyOptional({ default: 20, maximum: 100 }) @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(100) keyword?: string;
  @ApiPropertyOptional({ enum: user_role }) @IsOptional() @IsEnum(user_role) role?: user_role;
  @ApiPropertyOptional({ enum: user_status }) @IsOptional() @IsEnum(user_status) status?: user_status;
}
