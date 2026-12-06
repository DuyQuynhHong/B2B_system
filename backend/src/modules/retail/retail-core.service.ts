import { Injectable, StreamableFile } from '@nestjs/common';
import { isISO8601 } from 'class-validator';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  unauthorized,
} from '../../common/http-errors.js';
import { paginate } from '../../common/paginated-result.js';
import { PrismaService } from '../../database/prisma.service.js';
import { DataVisibilityService } from '../../common/authorization/data-visibility.service.js';
import { assignedLocation } from '../identity/auth.types.js';
import { MODEL_METADATA } from './model-metadata.js';
import type { Delegate, Input, Principal, Row, Transaction } from './retail.types.js';
import { invalid, object, uuid } from './retail.validation.js';

@Injectable()
export class RetailCore {
  constructor(
    readonly prisma: PrismaService,
    private readonly visibility: DataVisibilityService,
    private readonly config: ConfigService,
  ) {}

  subscriptionEnforcementDisabled() {
    return this.config.get<boolean>('DISABLE_SUBSCRIPTION_ENFORCEMENT') === true;
  }

  model(name: string, transaction: Transaction = this.prisma): Delegate {
    const meta = MODEL_METADATA[name];

    if (!meta) {
      throw new Error(`Unknown internal model ${name}`);
    }

    return (transaction as unknown as Record<string, Delegate>)[meta.key]!;
  }

  scope(name: string, principal: Principal): Input {
    const fields = MODEL_METADATA[name]!.fields;
    const scope: Input = fields.businessId ? { businessId: principal.businessId } : {};
    const location = assignedLocation(principal);

    if (location) {
      const parents: Record<string, [string, string]> = {
        PurchaseItem: ['purchases', 'Purchase'],
        StockAdjustmentItem: ['stockAdjustments', 'StockAdjustment'],
        StockTransferItem: ['stockTransfers', 'StockTransfer'],
        OrderItem: ['orders', 'Order'],
      };
      const parent = parents[name];

      if (parent) {
        return { ...scope, [parent[0]]: this.scope(parent[1], principal) };
      }

      if (location.kind === 'warehouses') {
        const warehouseId = location.id;

        if (name === 'Warehouse') {
          return { ...scope, id: warehouseId, branchId: null };
        }

        if (name === 'Branch') {
          return { ...scope, id: { in: [] } };
        }

        if (name === 'EmployeeSchedule') {
          return { ...scope, warehouseId };
        }

        if (name === 'StockTransfer') {
          return {
            ...scope,
            OR: [{ sourceWarehouseId: warehouseId }, { targetWarehouseId: warehouseId }],
          };
        }

        if (fields.warehouseId) {
          return { ...scope, warehouseId };
        }
      }
    }

    const branchId = location?.kind === 'branches' ? location.id : principal.branchId;

    if (!branchId) {
      return scope;
    }

    const warehouseScope =
      !location && principal.warehouseId
        ? { OR: [{ branchId }, { id: principal.warehouseId, branchId: null }] }
        : { branchId };

    if (name === 'Branch') {
      return { ...scope, id: branchId };
    }

    if (location && name === 'Customer') {
      return {
        ...scope,
        OR: [
          { code: 'KH_VANGLAI' },
          { homeBranchId: branchId },
          { orders: { some: { branchId } } },
        ],
      };
    }

    if (name === 'Warehouse') {
      return { ...scope, ...warehouseScope };
    }

    if (name === 'Promotion') {
      return {
        ...scope,
        OR: [
          { branchId },
          { branchId: null, promotionBranches: { some: { branchId } } },
          { branchId: null, promotionBranches: { none: {} } },
        ],
      };
    }

    if (fields.branchId) {
      return { ...scope, branchId };
    }

    if (name === 'StockTransfer') {
      return {
        ...scope,
        OR: [
          { warehousesStockTransfersBusinessIdSourceWarehouseIdTowarehouses: warehouseScope },
          { warehousesStockTransfersBusinessIdTargetWarehouseIdTowarehouses: warehouseScope },
        ],
      };
    }

    if (name === 'Refund') {
      return { ...scope, payments: { orders: { branchId } } };
    }

    if (['Delivery', 'Invoice', 'Payment', 'SaleReturn'].includes(name)) {
      return { ...scope, orders: { branchId } };
    }

    if (name === 'InventoryTransaction') {
      return { ...scope, inventories: { warehouses: warehouseScope } };
    }

    if (fields.warehouseId) {
      return { ...scope, warehouses: warehouseScope };
    }

    return scope;
  }

  async get(
    name: string,
    id: string,
    principal: Principal,
    transaction: Transaction = this.prisma,
  ) {
    uuid(id);
    const row = await this.model(name, transaction).findFirst({
      where: { AND: [this.scope(name, principal), { id }] },
    });

    if (!row) {
      throw notFound('RESOURCE_NOT_FOUND', `${name} was not found in your permitted scope`);
    }

    return row;
  }

  async reference(
    name: string,
    id: unknown,
    principal: Principal,
    transaction: Transaction,
    active = true,
  ) {
    const row = await this.get(name, uuid(id), principal, transaction);

    if (active && row.status !== undefined && row.status !== 'ACTIVE') {
      throw conflict('RESOURCE_INACTIVE', `${name} is inactive`);
    }

    return row;
  }

  async references(name: string, data: Input, principal: Principal, transaction: Transaction) {
    for (const relation of Object.values(MODEL_METADATA[name]!.relations)) {
      const field = relation.fields.find((key) => key !== 'businessId');

      if (field && data[field] !== undefined && data[field] !== null) {
        await this.reference(relation.model, data[field], principal, transaction);
      }
    }
  }

  referenceTransferTarget(id: unknown, principal: Principal, transaction: Transaction) {
    return this.reference(
      'Warehouse',
      id,
      { ...principal, branchId: null, managedLocation: undefined, workLocation: undefined },
      transaction,
    );
  }

  async run<T>(
    principal: Principal,
    action: (transaction: Transaction) => Promise<T>,
    entitled = true,
    lockKey = principal.businessId,
    lockForWrite = true,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(
        async (transaction) => {
          if (lockForWrite) {
            await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))::text`;

            const location = assignedLocation(principal);

            if (location) {
              const branch = { id: location.id, status: 'ACTIVE' as const };
              const warehouse = { ...branch, branchId: null };
              const assignment = principal.managedLocation
                ? location.kind === 'branches'
                  ? { managedBranch: branch }
                  : { managedWarehouse: warehouse }
                : location.kind === 'branches'
                  ? { branches: branch }
                  : { warehouses: warehouse };
              const current = await transaction.user.count({
                where: {
                  id: principal.userId,
                  businessId: principal.businessId,
                  status: 'ACTIVE',
                  authSessions: { some: { id: principal.sessionId, revokedAt: null } },
                  ...assignment,
                },
              });

              if (!current) {
                throw unauthorized(
                  'INVALID_ACCESS_TOKEN',
                  'Địa điểm làm việc hoặc quyền truy cập đã thay đổi. Hãy đăng nhập lại.',
                );
              }
            }
          }

          if (entitled && !this.subscriptionEnforcementDisabled()) {
            await this.entitlement(principal, transaction);
          }

          return action(transaction);
        },
        {
          timeout: 30000,
          maxWait: 10000,
          // Multi-query reads use a consistent snapshot without blocking business writes.
          isolationLevel: lockForWrite ? 'ReadCommitted' : 'RepeatableRead',
        },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw conflict('DUPLICATE_RESOURCE', 'A record with this unique value already exists');
        }

        if (['P2003', 'P2004', 'P2010', 'P2025'].includes(error.code)) {
          throw conflict(
            'DATA_CONSTRAINT',
            'The operation conflicts with related records or database constraints',
          );
        }
      }

      throw error;
    }
  }

  async entitlement(principal: Principal, transaction: Transaction) {
    const now = new Date();
    const subscription = await transaction.subscription.findFirst({
      where: {
        businessId: principal.businessId,
        status: { in: ['TRIAL', 'ACTIVE'] },
        startAt: { lte: now },
        endAt: { gt: now },
        OR: [{ status: 'ACTIVE' }, { trialEndsAt: null }, { trialEndsAt: { gt: now } }],
      },
    });

    if (!subscription) {
      throw forbidden(
        'SUBSCRIPTION_REQUIRED',
        'An active subscription is required for this operation',
      );
    }

    return object(subscription.planSnapshot);
  }

  async quota(model: string, principal: Principal, transaction: Transaction, additional = 1) {
    if (this.subscriptionEnforcementDisabled()) {
      return;
    }

    const field = (
      {
        Branch: 'maxBranches',
        Warehouse: 'maxWarehouses',
        Product: 'maxProducts',
        User: 'maxEmployees',
      } as Record<string, string>
    )[model];

    if (!field) {
      return;
    }

    const plan = await this.entitlement(principal, transaction);
    const maximum = plan[field];

    if (typeof maximum !== 'number' || !Number.isSafeInteger(maximum) || maximum < -1) {
      throw conflict('INVALID_SUBSCRIPTION', 'Subscription limits are invalid');
    }

    if (maximum === -1) {
      return;
    }

    const used = await this.model(model, transaction).count({
      where: {
        businessId: principal.businessId,
        ...(model === 'Warehouse' ? { branchId: null } : {}),
      },
    });

    if (used + additional > maximum) {
      throw forbidden('QUOTA_EXCEEDED', `${field} limit would be exceeded`);
    }
  }

  async list(
    name: string,
    principal: Principal,
    query: Input = {},
    extra: Input = {},
    transaction: Transaction = this.prisma,
    all = false,
  ) {
    const meta = MODEL_METADATA[name]!;
    const filters: Input = {};

    if (query.branchId !== undefined && !meta.fields.branchId) {
      const branchId = uuid(query.branchId, 'branchId');

      if (name === 'Branch') {
        filters.id = branchId;
      } else if (name === 'Refund') {
        filters.payments = { orders: { branchId } };
      } else if (['Delivery', 'Invoice', 'SaleReturn'].includes(name)) {
        filters.orders = { branchId };
      } else if (name === 'InventoryTransaction') {
        filters.inventories = { warehouses: { branchId } };
      } else if (name === 'StockTransfer') {
        filters.OR = [
          { warehousesStockTransfersBusinessIdSourceWarehouseIdTowarehouses: { branchId } },
          { warehousesStockTransfersBusinessIdTargetWarehouseIdTowarehouses: { branchId } },
        ];
      } else if (meta.fields.warehouseId) {
        filters.warehouses = { branchId };
      }
    }

    if (query.warehouseId !== undefined && !meta.fields.warehouseId) {
      const warehouseId = uuid(query.warehouseId, 'warehouseId');

      if (name === 'Refund') {
        filters.payments = {
          orders: { warehouseId, ...(query.branchId ? { branchId: query.branchId } : {}) },
        };
      } else if (['Delivery', 'Invoice'].includes(name)) {
        filters.orders = { warehouseId, ...(query.branchId ? { branchId: query.branchId } : {}) };
      } else if (name === 'StockTransfer') {
        filters.AND = [
          { OR: [{ sourceWarehouseId: warehouseId }, { targetWarehouseId: warehouseId }] },
        ];
      }
    }

    const allowed = new Set([
      'page',
      'limit',
      'keyword',
      'from',
      'to',
      'sort',
      'direction',
      'branchId',
      'warehouseId',
      'roleId',
      'productId',
      'categoryId',
      'brandId',
      'customerId',
      'supplierId',
      'userId',
      'createdBy',
      'assignedTo',
      'status',
      'method',
      'type',
      'code',
      'barcode',
      'sku',
      'registerCode',
    ]);

    for (const [key, value] of Object.entries(query)) {
      if (!allowed.has(key)) {
        invalid(`Unsupported query parameter ${key}`);
      }

      if (
        meta.fields[key] &&
        !['page', 'limit', 'keyword', 'from', 'to', 'sort', 'direction'].includes(key)
      ) {
        if (meta.fields[key]!.uuid) {
          uuid(value, key);
        }

        if (meta.fields[key]!.values && !meta.fields[key]!.values!.includes(String(value))) {
          invalid(`Invalid ${key}`);
        }

        filters[key] = value;
      }
    }

    const statusValues = meta.fields.status?.values;

    if (
      query.status === undefined &&
      extra.status === undefined &&
      statusValues?.includes('ACTIVE') &&
      statusValues.includes('INACTIVE')
    ) {
      filters.status = 'ACTIVE';
    }

    const keyword = query.keyword;

    if (keyword !== undefined) {
      if (typeof keyword !== 'string' || keyword.length > 200) {
        invalid('keyword must be a string of at most 200 characters');
      }

      const searchable = [
        'name',
        'fullName',
        'username',
        'code',
        'sku',
        'barcode',
        'phone',
        'email',
        'invoiceNo',
        'recipientName',
      ].filter((field) => meta.fields[field]);

      if (name === 'Inventory') {
        filters.products = {
          OR: ['name', 'code', 'sku'].map((field) => ({
            [field]: { contains: keyword, mode: 'insensitive' },
          })),
        };
      } else if (searchable.length) {
        const matches: Input[] = searchable.map((field) => ({
          [field]: { contains: keyword, mode: 'insensitive' },
        }));

        if (name === 'Order') {
          matches.push(
            { customers: { name: { contains: keyword, mode: 'insensitive' } } },
            { customers: { phone: { contains: keyword, mode: 'insensitive' } } },
          );
        }

        if (name === 'SaleReturn') {
          matches.push(
            { orders: { code: { contains: keyword, mode: 'insensitive' } } },
            { orders: { customers: { name: { contains: keyword, mode: 'insensitive' } } } },
            { orders: { customers: { phone: { contains: keyword, mode: 'insensitive' } } } },
          );
        }

        if (name === 'Invoice') {
          matches.push(
            { orders: { customers: { code: { contains: keyword, mode: 'insensitive' } } } },
            { orders: { customers: { name: { contains: keyword, mode: 'insensitive' } } } },
            { orders: { users: { fullName: { contains: keyword, mode: 'insensitive' } } } },
          );
        }

        if (name === 'StockAdjustment') {
          matches.push(
            {
              adjustmentBranchId: null,
              warehouses: { name: { contains: keyword, mode: 'insensitive' } },
            },
            { adjustmentBranch: { name: { contains: keyword, mode: 'insensitive' } } },
          );
        }

        filters.OR = matches;
      }
    }

    const dateField = ['refundedAt', 'orderDate', 'paymentDate', 'occurredAt', 'createdAt'].find(
      (field) => meta.fields[field],
    );

    if (dateField && (query.from || query.to)) {
      filters[dateField] = this.range(query);
    }

    const page = this.integer(query.page ?? 1, 1, 1000000, 'page');
    const limit = this.integer(query.limit ?? 20, 1, 100, 'limit');
    const sort = String(
      query.sort ?? (meta.fields.createdAt ? 'createdAt' : meta.fields.id ? 'id' : 'businessId'),
    );

    if (!meta.fields[sort] || !['asc', 'desc'].includes(String(query.direction ?? 'desc'))) {
      invalid('Invalid sort or direction');
    }

    if (!this.visibility.canRead(sort, principal.permissions)) {
      throw forbidden(
        'DATA_FIELD_FORBIDDEN',
        'Cannot sort by a field you are not permitted to read',
      );
    }

    const where = { AND: [this.scope(name, principal), filters, extra] };
    const delegate = this.model(name, transaction);
    const total = await delegate.count({ where });

    if (all && total > 10000) {
      throw badRequest('RESULT_TOO_LARGE', 'Narrow the filters to at most 10000 records');
    }

    const data = await delegate.findMany({
      where,
      orderBy: { [sort]: query.direction ?? 'desc' },
      ...(all ? { take: 10000 } : { skip: (page - 1) * limit, take: limit }),
    });
    const safe = data.map((row) => this.safe(row));

    return all ? safe : paginate(safe, total, page, limit);
  }

  async rows(
    name: string,
    principal: Principal,
    extra: Input = {},
    transaction: Transaction = this.prisma,
  ): Promise<Row[]> {
    return (await this.list(name, principal, {}, extra, transaction, true)) as Row[];
  }

  safe(row: Row): Row {
    const {
      passwordHash: _password,
      accessTokenHash: _access,
      refreshTokenHash: _refresh,
      ...safe
    } = row;

    return safe;
  }

  range(query: Input) {
    const range: Input = {};

    for (const key of ['from', 'to']) {
      if (query[key] === undefined) {
        continue;
      }

      const value = query[key];

      if (
        typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}(?:T.*(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)
      ) {
        invalid(`${key} must be a date or ISO timestamp with timezone`);
      }

      const date = new Date(value.length === 10 ? `${value}T00:00:00+07:00` : value);

      if (!Number.isFinite(date.getTime()) || !isISO8601(value, { strict: true })) {
        invalid(`Invalid ${key}`);
      }

      range[key === 'from' ? 'gte' : value.length === 10 ? 'lt' : 'lte'] =
        key === 'to' && value.length === 10 ? new Date(date.getTime() + 86400000) : date;
    }

    const from = range.gte as Date | undefined;
    const to = (range.lt ?? range.lte) as Date | undefined;

    if (from && to && from >= to) {
      invalid('from must precede to');
    }

    return range;
  }

  integer(value: unknown, minimum: number, maximum: number, field: string) {
    const number = Number(value);

    if (!Number.isSafeInteger(number) || number < minimum || number > maximum) {
      return invalid(`${field} must be an integer from ${minimum} to ${maximum}`);
    }

    return number;
  }

  csv(name: string, rows: Row[], principal: Principal) {
    const columns = Object.keys(MODEL_METADATA[name]!.fields).filter((field) =>
      this.visibility.canRead(field, principal.permissions),
    );
    const cell = (value: unknown) => {
      let output =
        value === null || value === undefined
          ? ''
          : value instanceof Date
            ? value.toISOString()
            : String(value);

      if (/^[=+@\-\t\r]/.test(output)) {
        output = `'${output}`;
      }

      return `"${output.replaceAll('"', '""')}"`;
    };
    const content =
      '\uFEFF' +
      [
        columns.map(cell).join(','),
        ...rows.map((row) => columns.map((field) => cell(row[field])).join(',')),
      ].join('\r\n');

    return new StreamableFile(Buffer.from(content), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="${name}.csv"`,
    });
  }

  assertState(row: Row, states: string[]) {
    if (!states.includes(String(row.status))) {
      throw conflict(
        'INVALID_STATE',
        `Operation is not allowed while status is ${String(row.status)}`,
      );
    }
  }

  async child(
    name: string,
    id: string,
    parentField: string,
    parentId: string,
    principal: Principal,
    transaction: Transaction,
  ) {
    const row = await this.get(name, id, principal, transaction);

    if (row[parentField] !== parentId) {
      throw notFound('ITEM_NOT_FOUND', 'Item does not belong to this document');
    }

    return row;
  }

  async stock(
    principal: Principal,
    warehouseId: string,
    productId: string,
    transaction: Transaction,
  ) {
    await this.reference('Warehouse', warehouseId, principal, transaction);
    await this.reference('Product', productId, principal, transaction);

    return transaction.inventory.upsert({
      where: {
        businessId_warehouseId_productId: {
          businessId: principal.businessId,
          warehouseId,
          productId,
        },
      },
      create: { businessId: principal.businessId, warehouseId, productId },
      update: {},
    });
  }

  async move(
    principal: Principal,
    transaction: Transaction,
    warehouseId: string,
    productId: string,
    quantity: Prisma.Decimal,
    type: string,
    referenceType: string,
    referenceId: string,
    operationKey: string,
    unitCost?: Prisma.Decimal,
    referenceItemId?: string,
  ) {
    quantity = quantity.toDecimalPlaces(3);

    if (quantity.isZero()) {
      invalid('Stock movement rounds to zero at 3 decimal places');
    }

    const inventory = await this.stock(principal, warehouseId, productId, transaction);
    const previous = await transaction.inventoryTransaction.findFirst({
      where: { businessId: principal.businessId, operationKey },
    });

    if (previous) {
      return inventory;
    }

    const settings = await transaction.businessSetting.findUniqueOrThrow({
      where: { businessId: principal.businessId },
    });
    const next = inventory.quantity.plus(quantity);

    if (quantity.lt(0) && !settings.allowNegativeStock && next.lt(inventory.reservedQuantity)) {
      throw conflict('INSUFFICIENT_STOCK', 'Insufficient available stock');
    }

    const cost = unitCost ?? inventory.averageCost;
    const averageCost =
      quantity.gt(0) && next.gt(0)
        ? inventory.quantity.lte(0)
          ? cost
          : inventory.quantity
              .mul(inventory.averageCost)
              .plus(quantity.mul(cost))
              .div(next)
              .toDecimalPlaces(4)
        : inventory.averageCost;

    await transaction.inventoryTransaction.create({
      data: {
        businessId: principal.businessId,
        warehouseId,
        productId,
        createdBy: principal.userId,
        type: type as Prisma.InventoryTransactionCreateInput['type'],
        quantity,
        referenceType,
        referenceId,
        referenceItemId,
        operationKey,
        unitCost: cost,
      },
    });

    return transaction.inventory.update({
      where: { id: inventory.id },
      data: { quantity: next, averageCost, version: { increment: 1 } },
    });
  }

  async cashPeriod(principal: Principal, branchId: string, at: Date, transaction: Transaction) {
    const closed = await transaction.cashSettlement.findFirst({
      where: {
        businessId: principal.businessId,
        branchId,
        status: 'CLOSED',
        periodStart: { lte: at },
        periodEnd: { gt: at },
      },
    });

    if (closed) {
      throw conflict('CASH_PERIOD_CLOSED', 'This cash period is already closed');
    }
  }

  async checkBranch(
    principal: Principal,
    warehouseId: string,
    transaction: Transaction,
    expectedBranchId?: string,
  ) {
    const warehouse = await this.reference('Warehouse', warehouseId, principal, transaction);

    if (warehouse.isDamagedWarehouse) {
      throw conflict('DAMAGED_WAREHOUSE', 'Không thể bán hàng từ kho hàng hỏng.');
    }

    if (expectedBranchId && warehouse.branchId && warehouse.branchId !== expectedBranchId) {
      throw conflict('LOCATION_MISMATCH', 'Warehouse does not belong to the selling branch');
    }

    return warehouse;
  }
}
