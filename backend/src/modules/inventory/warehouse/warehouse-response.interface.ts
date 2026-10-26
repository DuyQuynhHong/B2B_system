import type { entity_status } from '../../../../generated/prisma/enums.js';

export interface WarehouseResponse {
  id: string;
  code: string;
  name: string;
  address: string;
  status: entity_status;
}
