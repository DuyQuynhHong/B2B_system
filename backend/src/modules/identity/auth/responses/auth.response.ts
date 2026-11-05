import { ApiProperty } from '@nestjs/swagger';
import type { AuthResponse } from '../interfaces/auth-response.interface.js';
import { UserResponseModel } from '../../users/responses/user.response.js';

export class AuthResponseModel implements AuthResponse {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ type: () => UserResponseModel })
  user!: UserResponseModel;
}
