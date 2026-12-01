import { ApiPropertyOptional } from '@nestjs/swagger';
import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  RoleRecordResponse as CreateRoleResponse,
  RoleRecordResponse as DeleteRoleResponse,
  RoleRecordResponse as GetRoleResponse,
  PermissionRecordResponse as ListPermissionsResponse,
  RoleRecordResponse as UpdateRoleResponse,
  RoleRecordResponse as UpdateRoleStatusResponse,
} from '../../../common/responses/entities.response.js';

export {
  RolePermissionDetailResponse as ListRolePermissionsResponse,
  RolePermissionDetailResponse as SetRolePermissionsResponse,
} from '../../../common/responses/operations.response.js';

export type ListPermissionsOutput = PaginatedResponse<Entity.PermissionRecordResponse>;

export class ListRolesResponse extends Entity.RoleRecordResponse {
  @ApiPropertyOptional({ type: [String] })
  permissionCodes?: string[];

  @ApiPropertyOptional({ type: [String] })
  permissionScope?: string[];

  @ApiPropertyOptional({ type: Number, nullable: true })
  userCount?: number | null;
}

export type ListRolesOutput = PaginatedResponse<ListRolesResponse>;

export type CreateRoleOutput = SuccessResponse<Entity.RoleRecordResponse>;

export type DeleteRoleOutput = SuccessResponse<Entity.RoleRecordResponse>;

export type ListRolePermissionsOutput = SuccessResponse<Contract.RolePermissionDetailResponse[]>;

export type SetRolePermissionsOutput = SuccessResponse<Contract.RolePermissionDetailResponse[]>;

export type UpdateRoleStatusOutput = SuccessResponse<Entity.RoleRecordResponse>;

export type GetRoleOutput = SuccessResponse<Entity.RoleRecordResponse>;

export type UpdateRoleOutput = SuccessResponse<Entity.RoleRecordResponse>;
