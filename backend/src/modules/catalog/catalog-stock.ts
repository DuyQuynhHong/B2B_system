import { Prisma } from '../../../generated/prisma/client.js';
import { conflict } from '../../common/http-errors.js';
import { assignedLocation } from '../identity/auth.types.js';
import type { RetailCore } from '../retail/retail-core.service.js';
import type { Principal, Transaction } from '../retail/retail.types.js';
import type { CatalogStockQueryDto } from './catalog-stock.query.dto.js';

type Location = Pick<CatalogStockQueryDto, 'branchId' | 'warehouseId'>;
type StockFilter = NonNullable<CatalogStockQueryDto['stockFilter']>;
type StockRow = { id: string; stock: Prisma.Decimal };
type WarehouseStock = StockRow & { available: Prisma.Decimal };

export async function stockLocations(
  transaction: Transaction,
  principal: Principal,
  stock: WarehouseStock[],
  sellableOnly = false,
) {
  const location = assignedLocation(principal);
  const warehouses = await transaction.warehouse.findMany({
    where: {
      businessId: principal.businessId,
      branchId: principal.branchId ?? undefined,
      id: location?.kind === 'warehouses' ? location.id : undefined,
      ...(sellableOnly ? { status: 'ACTIVE', isDamagedWarehouse: false } : {}),
    },
    select: {
      id: true,
      name: true,
      branchId: true,
      isDamagedWarehouse: true,
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  const byWarehouse = new Map(stock.map((row) => [row.id, row]));
  const zero = new Prisma.Decimal(0);
  const groups = new Map<
    string,
    {
      id: string;
      branchId: string | null;
      name: string;
      quantity: Prisma.Decimal;
      availableQuantity: Prisma.Decimal;
      warehouses: {
        id: string;
        name: string;
        quantity: Prisma.Decimal;
        availableQuantity: Prisma.Decimal;
      }[];
    }
  >();
  let totalQuantity = zero;
  let totalAvailable = zero;

  for (const warehouse of warehouses) {
    const row = byWarehouse.get(warehouse.id);

    if (warehouse.isDamagedWarehouse && !row) {
      continue;
    }

    const quantity = row?.stock ?? zero;
    const availableQuantity = row?.available ?? zero;
    const group = groups.get(warehouse.id) ?? {
      id: warehouse.id,
      branchId: warehouse.branchId,
      name: warehouse.name,
      quantity: zero,
      availableQuantity: zero,
      warehouses: [],
    };

    group.quantity = group.quantity.plus(quantity);
    group.availableQuantity = group.availableQuantity.plus(availableQuantity);
    group.warehouses.push({ id: warehouse.id, name: warehouse.name, quantity, availableQuantity });
    groups.set(warehouse.id, group);
    totalQuantity = totalQuantity.plus(quantity);
    totalAvailable = totalAvailable.plus(availableQuantity);
  }

  const locations = [...groups.values()].sort(
    (left, right) =>
      Number(!left.branchId) - Number(!right.branchId) || left.name.localeCompare(right.name, 'vi'),
  );

  return { totalQuantity, totalAvailable, locations };
}

export async function catalogStockLocation(
  core: RetailCore,
  principal: Principal,
  transaction: Transaction,
  { branchId, warehouseId }: Location,
): Promise<Location> {
  const location = assignedLocation(principal);

  if (branchId) {
    await core.reference('Branch', branchId, principal, transaction);
  }

  if (warehouseId) {
    const warehouse = await core.reference('Warehouse', warehouseId, principal, transaction);

    if (branchId && warehouse.branchId !== branchId) {
      throw conflict('LOCATION_MISMATCH', 'Hãy chọn riêng kho hoặc chi nhánh để xem tồn.');
    }
  }

  return {
    warehouseId: warehouseId ?? (location?.kind === 'warehouses' ? location.id : undefined),
    branchId: branchId ?? (warehouseId ? undefined : (principal.branchId ?? undefined)),
  };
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

function comboStockSql(
  businessId: string,
  location: Location,
  ids: string[] | undefined,
  select: Prisma.Sql,
) {
  const combos = ids
    ? Prisma.sql`AND c.combo_id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})`
    : Prisma.empty;

  return Prisma.sql`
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
    ${select}
  `;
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

  const rows = await transaction.$queryRaw<StockRow[]>(
    comboStockSql(
      businessId,
      location,
      ids,
      Prisma.sql`SELECT combo_id AS id, SUM(stock) AS stock FROM warehouse_stock GROUP BY combo_id`,
    ),
  );

  return new Map(rows.map(({ id, stock }) => [id, stock]));
}

export async function comboStockLocations(
  transaction: Transaction,
  principal: Principal,
  id: string,
) {
  const location = assignedLocation(principal);
  const rows = await transaction.$queryRaw<StockRow[]>(
    comboStockSql(
      principal.businessId,
      {
        branchId: principal.branchId ?? undefined,
        warehouseId: location?.kind === 'warehouses' ? location.id : undefined,
      },
      [id],
      Prisma.sql`SELECT warehouse_id AS id, stock FROM warehouse_stock`,
    ),
  );

  return stockLocations(
    transaction,
    principal,
    rows.map((row) => ({ ...row, available: row.stock })),
    true,
  );
}
