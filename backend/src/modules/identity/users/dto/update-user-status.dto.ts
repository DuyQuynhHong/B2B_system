import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { user_status } from '../../../../../generated/prisma/enums.js';

export class UpdateUserStatusDto {
  @ApiProperty({ enum: user_status })
  @IsEnum(user_status)
  status!: user_status;
}
