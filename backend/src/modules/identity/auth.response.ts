import { ApiProperty } from '@nestjs/swagger';

class RoleSummaryResponse {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;
}

class BusinessSummaryResponse extends RoleSummaryResponse {}

export class CurrentUserResponse {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  businessId!: string;

  @ApiProperty({ type: String, nullable: true })
  branchId!: string | null;

  @ApiProperty()
  username!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ type: String, nullable: true })
  email!: string | null;

  @ApiProperty({ type: String, nullable: true })
  phone!: string | null;

  @ApiProperty({ type: RoleSummaryResponse })
  role!: RoleSummaryResponse;

  @ApiProperty({ type: [String] })
  permissions!: string[];

  @ApiProperty({ type: BusinessSummaryResponse })
  business!: BusinessSummaryResponse;
}

export class AuthResponse {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ enum: ['Bearer'] })
  tokenType!: string;

  @ApiProperty({ description: 'Access token lifetime in seconds' })
  expiresIn!: number;

  @ApiProperty({ type: String, format: 'date-time' })
  refreshExpiresAt!: Date;

  @ApiProperty({ type: CurrentUserResponse })
  user!: CurrentUserResponse;
}

export class LogoutResponse {
  @ApiProperty()
  loggedOut!: boolean;
}

export class PasswordChangedResponse {
  @ApiProperty()
  passwordChanged!: boolean;

  @ApiProperty()
  signInRequired!: boolean;
}

export class AcceptedResponse {
  @ApiProperty()
  accepted!: boolean;
}
