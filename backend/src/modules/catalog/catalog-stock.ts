import { Prisma } from '../../../generated/prisma/client.js';
import { conflict } from '../../common/http-errors.js';
import type { RetailCore } from '../retail/retail-core.service.js';
import type { Principal, Transaction } from '../retail/retail.types.js';
import type { CatalogStockQueryDto } from './catalog-stock.query.dto.js';

type Location = Pick<CatalogStockQueryDto, 'branchId' | 'warehouseId'>;
type StockFilter = NonNullable<CatalogStockQueryDto['stockFilter']>;
type StockRow = { id: string; stock: Prisma.Decimal };

export async function catalogStockLocation(
  core: RetailCore,
  principal: Principal,
  transaction: Transaction,
  { branchId, warehouseId }: Location,
): Promise<Location> {
  if (branchId) {
    await core.reference('Branch', branchId, principal, transaction);
  }

  if (warehouseId) {
    const warehouse = await core.reference('Warehouse', warehouseId, principal, transaction);

    if (branchId && warehouse.branchId !== branchId) {
      throw conflict('WAREHOUSE_BRANCH_MISMATCH', 'Kho không thuộc chi nhánh đã chọn.');
    }
  }

  return { warehouseId, branchId: branchId ?? principal.branchId ?? undefined };
}

function warehouseSql({ branchId, warehouseId }: Location) {
  return Prisma.sql`
    ${branchId ? Prisma.sql`AND w.branch_id = ${branchId}::uuid` : Prisma.empty}
    ${warehouseId ? Prisma.sql`AND w.id = ${warehouseId}::uuid` : Prisma.empty}
  `;
}

export async function productStockIds(
  transaction: Transaction,
  businessId: string,
  location: Location,
  filter: StockFilter,
) {
  const rows = await transaction.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT i.product_id AS id
    FROM inventories i
    JOIN warehouses w ON w.business_id = i.business_id AND w.id = i.warehouse_id
    WHERE i.business_id = ${businessId}::uuid ${warehouseSql(location)}
    GROUP BY i.product_id
    HAVING SUM(i.quantity) > 0
      ${filter === 'LOW' ? Prisma.sql`AND SUM(i.quantity) < 10` : Prisma.empty}
  `);

  return rows.map(({ id }) => id);
}

export async function comboStock(
  transaction: Transaction,
  businessId: string,
  location: Location,
  ids?: string[],
) {
  if (ids?.length === 0) {
    return new Map<string, Prisma.Decimal>();
  }

  const combos = ids
    ? Prisma.sql`AND c.combo_id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})`
    : Prisma.empty;
  const rows = await transaction.$queryRaw<StockRow[]>(Prisma.sql`
    WITH components AS (
      SELECT c.combo_id, c.product_id, c.quantity
      FROM combo_items c
      WHERE c.business_id = ${businessId}::uuid ${combos}
    ), component_counts AS (
      SELECT combo_id, COUNT(*) AS required_count FROM components GROUP BY combo_id
    ), warehouse_stock AS (
      SELECT c.combo_id, i.warehouse_id,
        MIN(FLOOR(GREATEST(i.quantity - i.reserved_quantity, 0) / c.quantity)) AS stock
      FROM components c
      JOIN inventories i ON i.business_id = ${businessId}::uuid AND i.product_id = c.product_id
      JOIN products p ON p.business_id = i.business_id AND p.id = i.product_id AND p.status = 'ACTIVE'
      JOIN warehouses w ON w.business_id = i.business_id AND w.id = i.warehouse_id
      JOIN component_counts counts ON counts.combo_id = c.combo_id
      WHERE w.status = 'ACTIVE' AND NOT w.is_damaged_warehouse ${warehouseSql(location)}
      GROUP BY c.combo_id, i.warehouse_id, counts.required_count
      HAVING COUNT(*) = counts.required_count
    )
    SELECT combo_id AS id, SUM(stock) AS stock FROM warehouse_stock GROUP BY combo_id
  `);

  return new Map(rows.map(({ id, stock }) => [id, stock]));
}
