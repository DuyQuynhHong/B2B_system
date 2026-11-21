import type {
  PaginatedResponse,
  SuccessResponse,
} from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  BranchRecordResponse as CreateBranchResponse,
  BranchRecordResponse as GetBranchResponse,
  BranchRecordResponse as ListBranchesResponse,
  UserRecordResponse as ListBranchUsersResponse,
  BranchRecordResponse as UpdateBranchResponse,
  BranchRecordResponse as UpdateBranchStatusResponse,
} from '../../../common/responses/entities.response.js';

export { ResourceSummaryResponse as GetBranchSummaryResponse } from '../../../common/responses/operations.response.js';

export type ListBranchesOutput = PaginatedResponse<Entity.BranchRecordResponse>;

export type CreateBranchOutput = SuccessResponse<Entity.BranchRecordResponse>;

export type GetBranchSummaryOutput = SuccessResponse<Contract.ResourceSummaryResponse>;

export type UpdateBranchStatusOutput = SuccessResponse<Entity.BranchRecordResponse>;

export type ListBranchUsersOutput = PaginatedResponse<Entity.UserRecordResponse>;

export type GetBranchOutput = SuccessResponse<Entity.BranchRecordResponse>;

export type UpdateBranchOutput = SuccessResponse<Entity.BranchRecordResponse>;
