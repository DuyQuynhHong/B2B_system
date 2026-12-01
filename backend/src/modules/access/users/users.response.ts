import { ApiProperty } from '@nestjs/swagger';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  UserRecordResponse as ChangeUserRoleResponse,
  UserRecordResponse as CreateUserResponse,
  UserRecordResponse as GetUserResponse,
  UserRecordResponse as ListUsersResponse,
  UserRecordResponse as MoveUserToBranchResponse,
  UserRecordResponse as UpdateUserResponse,
  UserRecordResponse as UpdateUserStatusResponse,
} from '../../../common/responses/entities.response.js';

export { PasswordResetResultResponse as ResetUserPasswordResponse } from '../../../common/responses/operations.response.js';

export type ListUsersOutput = PaginatedResponse<Entity.UserRecordResponse>;

export type CreateUserOutput = SuccessResponse<Entity.UserRecordResponse>;

export type ResetUserPasswordOutput = SuccessResponse<Contract.PasswordResetResultResponse>;

export type UpdateUserStatusOutput = SuccessResponse<Entity.UserRecordResponse>;

export type MoveUserToBranchOutput = SuccessResponse<Entity.UserRecordResponse>;

export type ChangeUserRoleOutput = SuccessResponse<Entity.UserRecordResponse>;

export type GetUserOutput = SuccessResponse<Entity.UserRecordResponse>;

export type UpdateUserOutput = SuccessResponse<Entity.UserRecordResponse>;

class LocationManagerRoleResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;
}

class LocationManagerEmployeeResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty()
  username!: string;

  @ApiProperty({ type: String, nullable: true })
  phone!: string | null;

  @ApiProperty()
  status!: string;

  @ApiProperty({ type: LocationManagerRoleResponse })
  role!: LocationManagerRoleResponse;

  @ApiProperty({ type: LocationManagerRoleResponse, nullable: true })
  previousRole!: LocationManagerRoleResponse | null;
}

export class LocationManagerCandidatesResponse {
  @ApiProperty({ type: LocationManagerEmployeeResponse, nullable: true })
  current!: LocationManagerEmployeeResponse | null;

  @ApiProperty({ type: [LocationManagerEmployeeResponse] })
  candidates!: LocationManagerEmployeeResponse[];

  @ApiProperty({ description: 'Eligible employees at this location before applying the keyword' })
  eligibleCount!: number;
}

export class AssignLocationManagerResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  previousUserId!: string | null;

  @ApiProperty({ type: LocationManagerEmployeeResponse, nullable: true })
  previous!: LocationManagerEmployeeResponse | null;

  @ApiProperty({ type: LocationManagerEmployeeResponse })
  current!: LocationManagerEmployeeResponse;
}
