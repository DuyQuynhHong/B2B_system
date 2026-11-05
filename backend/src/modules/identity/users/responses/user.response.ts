import { ApiProperty } from '@nestjs/swagger';
import { user_role, user_status } from '../../../../../generated/prisma/enums.js';
import type { UserResponse } from '../interfaces/user-response.interface.js';

export class UserResponseModel implements UserResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  username!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty({ type: String, nullable: true })
  phone!: string | null;

  @ApiProperty({ enum: user_status })
  status!: user_status;

  @ApiProperty({ enum: user_role })
  role!: user_role;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;
}
