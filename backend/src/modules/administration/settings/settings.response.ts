import type { SuccessResponse } from '../../../common/responses/api-response.types.js';
import type * as Entity from '../../../common/responses/entities.response.js';
import type * as Contract from '../../../common/responses/operations.response.js';

export {
  BusinessSettingRecordResponse as UpdateBusinessSettingsResponse,
  BusinessSettingRecordResponse as UpdateInventorySettingsResponse,
  BusinessSettingRecordResponse as UpdateOrderSettingsResponse,
  BusinessSettingRecordResponse as UpdateTaxSettingsResponse,
} from '../../../common/responses/entities.response.js';

export {
  GetBusinessSettingsDataResponse as GetBusinessSettingsResponse,
  GetInventorySettingsDataResponse as GetInventorySettingsResponse,
  GetOrderSettingsDataResponse as GetOrderSettingsResponse,
  GetTaxSettingsDataResponse as GetTaxSettingsResponse,
} from '../../../common/responses/operations.response.js';

export type GetInventorySettingsOutput = SuccessResponse<Contract.GetInventorySettingsDataResponse>;

export type UpdateInventorySettingsOutput = SuccessResponse<Entity.BusinessSettingRecordResponse>;

export type GetBusinessSettingsOutput = SuccessResponse<Contract.GetBusinessSettingsDataResponse>;

export type UpdateBusinessSettingsOutput = SuccessResponse<Entity.BusinessSettingRecordResponse>;

export type GetOrderSettingsOutput = SuccessResponse<Contract.GetOrderSettingsDataResponse>;

export type UpdateOrderSettingsOutput = SuccessResponse<Entity.BusinessSettingRecordResponse>;

export type GetTaxSettingsOutput = SuccessResponse<Contract.GetTaxSettingsDataResponse>;

export type UpdateTaxSettingsOutput = SuccessResponse<Entity.BusinessSettingRecordResponse>;
