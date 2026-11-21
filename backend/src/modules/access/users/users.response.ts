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
