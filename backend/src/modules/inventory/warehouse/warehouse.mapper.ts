import type { warehouses } from '../../../../generated/prisma/client.js';
import type { WarehouseResponse } from './warehouse-response.interface.js';

export function toWarehouseResponse(row: warehouses): WarehouseResponse {
  return { id: row.id, code: row.code, name: row.name, address: row.address, status: row.status };
}
