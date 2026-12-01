import { ApiProperty } from '@nestjs/swagger';
import type { SuccessResponse } from '../../common/responses/api-response.types.js';

class RoleSummaryResponse {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;
}

class BusinessSummaryResponse extends RoleSummaryResponse {}

class ManagedLocationResponse {
  @ApiProperty({ enum: ['branches', 'warehouses'] })
  kind!: 'branches' | 'warehouses';

  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;
}

export class CurrentUserResponse {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  businessId!: string;

  @ApiProperty({ type: String, nullable: true })
  branchId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  warehouseId!: string | null;

  @ApiProperty({ type: ManagedLocationResponse, required: false })
  managedLocation?: ManagedLocationResponse;

  @ApiProperty({ type: ManagedLocationResponse, required: false })
  workLocation?: ManagedLocationResponse;

  @ApiProperty()
  username!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ type: String, nullable: true })
  email!: string | null;

  @ApiProperty({ type: String, nullable: true })
  phone!: string | null;

  @ApiProperty({ type: String, nullable: true })
  firstName!: string | null;

  @ApiProperty({ type: String, nullable: true })
  lastName!: string | null;

  @ApiProperty({ type: String, nullable: true })
  gender!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  dob!: Date | null;

  @ApiProperty({ type: String, nullable: true })
  address!: string | null;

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
  refreshExpiresAt!: string;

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

export type RegisterBusinessOutput = SuccessResponse<AuthResponse>;

export type LoginOutput = SuccessResponse<AuthResponse>;

export type RefreshOutput = SuccessResponse<AuthResponse>;

export type GetCurrentUserOutput = SuccessResponse<CurrentUserResponse>;

export type LogoutOutput = SuccessResponse<LogoutResponse>;

export type ChangePasswordOutput = SuccessResponse<PasswordChangedResponse>;

export type ForgotPasswordOutput = SuccessResponse<AcceptedResponse>;

export type ResetPasswordOutput = SuccessResponse<PasswordChangedResponse>;
