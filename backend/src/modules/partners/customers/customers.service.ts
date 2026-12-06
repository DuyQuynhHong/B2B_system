import { Injectable } from '@nestjs/common';
import { forbidden, notFound } from '../../../common/http-errors.js';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { CsvService } from '../../../common/csv/csv.service.js';
import { PaginatedResult } from '../../../common/paginated-result.js';
import { assignedLocation } from '../../identity/auth.types.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { MODEL_METADATA } from '../../retail/model-metadata.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type {
  Input,
  Principal,
  Row,
  Transaction,
  UploadedAsset,
} from '../../retail/retail.types.js';
import { allow, decimal, invalid, object, sum, validate } from '../../retail/retail.validation.js';
import * as Dto from './customers.dto.js';
import * as Queries from './customers.query.dto.js';

const WALK_IN_CODE = 'KH_VANGLAI';

type CustomerStats = { totalSpent: number; orderCount: number };

function customerOrderFilter(customer: Row): Prisma.OrderWhereInput {
  const customerId = String(customer.id);

  return customer.code === WALK_IN_CODE
    ? { OR: [{ customerId }, { customerId: null }] }
    : { customerId };
}

function assertEditableCustomer(customer: Input) {
  if (customer.code === WALK_IN_CODE) {
    invalid('Mã KH_VANGLAI dành cho hồ sơ khách vãng lai của hệ thống.');
  }
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly csv: CsvService,
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
  ) {}

  private branchPrincipal(principal: Principal, scope: Queries.CustomerLocationQueryDto) {
    const location = assignedLocation(principal);
    const branchId = location?.kind === 'branches' ? location.id : principal.branchId;

    if (
      scope.warehouseId ||
      location?.kind === 'warehouses' ||
      (!branchId && principal.warehouseId)
    ) {
      throw forbidden(
        'LOCATION_SCOPE',
        'Dữ liệu khách hàng chỉ có ở phạm vi tổng hoặc chi nhánh bán hàng.',
      );
    }

    if (branchId && scope.branchId && branchId !== scope.branchId) {
      throw forbidden(
        'LOCATION_SCOPE',
        'Bạn chỉ có thể truy cập khách hàng của chi nhánh được phân công.',
      );
    }

    return { ...principal, branchId: branchId ?? scope.branchId ?? null };
  }

  private async getScopedCustomer(id: string, principal: Principal, transaction: Transaction) {
    const customer = await this.core.get('Customer', id, principal, transaction);

    if (principal.branchId && customer.homeBranchId !== principal.branchId) {
      throw notFound('CUSTOMER_NOT_FOUND', 'Không tìm thấy khách hàng ở chi nhánh đang chọn.');
    }

    return customer;
  }

  private async assertStaffCanEdit(principal: Principal, customer: Row, transaction: Transaction) {
    const branch = principal.workLocation;

    if (branch?.kind !== 'branches') {
      return;
    }

    const outsideBranch = await transaction.order.count({
      where: {
        businessId: principal.businessId,
        customerId: String(customer.id),
        branchId: { not: branch.id },
      },
    });

    if (customer.homeBranchId !== branch.id || outsideBranch > 0) {
      throw forbidden(
        'LOCATION_SCOPE',
        'Hồ sơ này cần được chỉnh sửa từ tài khoản quản lý toàn chuỗi.',
      );
    }
  }

  deleteCustomer(principal: Principal, id: string, scope: Queries.CustomerLocationQueryDto = {}) {
    return this.transactions.run(
      this.branchPrincipal(principal, scope),
      { params: { id } },
      {
        write: true,
        audit: { action: 'customers.deleteCustomer', resource: 'Customer', model: 'Customer' },
      },
      async (_context, transaction) => {
        const customer = await this.getScopedCustomer(id, principal, transaction);

        assertEditableCustomer(customer);
        await this.assertStaffCanEdit(principal, customer, transaction);
        const orders = await transaction.order.count({
          where: { customerId: id, businessId: principal.businessId },
        });

        if (orders > 0) {
          invalid('Khách hàng đã có đơn hàng, không thể xóa lịch sử giao dịch.');
        }

        await transaction.customer.deleteMany({
          where: { id, businessId: principal.businessId },
        });

        return { deleted: true };
      },
    );
  }

  private async customerFilters(principal: Principal, query: Input, transaction: Transaction) {
    const {
      gender,
      minSpent,
      maxSpent,
      excludeWalkIn,
      branchId: _branchId,
      warehouseId: _warehouseId,
      ...baseQuery
    } = query;
    const where = this.core.scope('Order', principal) as Prisma.OrderWhereInput;
    const [counts, totals] = await Promise.all([
      transaction.order.groupBy({ by: ['customerId'], where, _count: { _all: true } }),
      transaction.order.groupBy({
        by: ['customerId'],
        where: { AND: [where, { status: 'COMPLETED' }] },
        _sum: { totalAmount: true },
      }),
    ]);
    const groupedStats = new Map<string | null, CustomerStats>();

    for (const count of counts) {
      groupedStats.set(count.customerId, { totalSpent: 0, orderCount: count._count._all });
    }

    for (const total of totals) {
      const current = groupedStats.get(total.customerId);

      if (current) {
        current.totalSpent = decimal(total._sum.totalAmount ?? 0).toNumber();
      }
    }

    const extra: Input = {
      ...(principal.branchId ? { homeBranchId: principal.branchId } : {}),
      ...(gender ? { gender } : {}),
      ...(excludeWalkIn === 'true' ? { NOT: { code: WALK_IN_CODE } } : {}),
    };
    const guestStats = groupedStats.get(null);
    const stats = new Map<string, CustomerStats>();

    for (const [id, value] of groupedStats) {
      if (id !== null) {
        stats.set(id, value);
      }
    }

    const statsFor = (customer: Row): CustomerStats => {
      const linked = stats.get(String(customer.id));
      const guest = customer.code === WALK_IN_CODE ? guestStats : undefined;

      return {
        totalSpent: (linked?.totalSpent ?? 0) + (guest?.totalSpent ?? 0),
        orderCount: (linked?.orderCount ?? 0) + (guest?.orderCount ?? 0),
      };
    };

    if (minSpent !== undefined || maxSpent !== undefined) {
      const min = Number(minSpent ?? 0);
      const max = maxSpent === undefined ? Infinity : Number(maxSpent);

      if (
        !Number.isSafeInteger(min) ||
        min < 0 ||
        (max !== Infinity && (!Number.isSafeInteger(max) || max < min))
      ) {
        invalid('Khoảng chi tiêu không hợp lệ.');
      }

      const filterStats = new Map(stats);

      if (guestStats && excludeWalkIn !== 'true') {
        const guest = await transaction.customer.findUnique({
          where: { businessId_code: { businessId: principal.businessId, code: WALK_IN_CODE } },
        });

        if (guest) {
          filterStats.set(guest.id, statsFor(guest));
        }
      }

      const matchingIds = [...filterStats]
        .filter(([, value]) => value.totalSpent >= min && value.totalSpent <= max)
        .map(([id]) => id);

      extra.OR = [{ id: { in: matchingIds } }];

      if (min === 0) {
        (extra.OR as Input[]).push({
          id: { notIn: [...filterStats.keys()] },
        });
      }
    }

    return { baseQuery, extra, statsFor };
  }

  importCustomers(
    principal: Principal,
    body: Dto.ImportCustomersDto,
    file?: UploadedAsset,
    scope: Queries.CustomerLocationQueryDto = {},
  ) {
    return this.transactions.run(
      this.branchPrincipal(principal, scope),
      { body, file },
      {
        write: true,
        audit: { action: 'customers.importCustomers', resource: 'Customer', model: 'Customer' },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const resource = RESOURCES['Customer']!;
        const model = resource.model;

        allow(body, ['rows']);
        const rows = context.file ? this.csv.parse(context.file.buffer) : body.rows;

        if (!Array.isArray(rows) || rows.length < 1 || rows.length > 1000) {
          invalid('Import accepts 1 to 1000 rows (JSON rows or UTF-8 CSV file)');
        }

        await this.core.quota(model, principal, transaction, rows.length);
        const created: Row[] = [];

        for (const raw of rows as unknown[]) {
          const input = object(raw);

          for (const [key, value] of Object.entries(input)) {
            const field = MODEL_METADATA[model]!.fields[key];

            if (value === '' && field?.nullable) {
              input[key] = null;
            } else if (typeof value === 'string' && field?.type === 'Int') {
              input[key] = Number(value);
            }
          }

          assertEditableCustomer(input);
          const homeBranchId = input.homeBranchId ?? principal.branchId ?? undefined;

          created.push(
            await this.catalogRules.create(
              'Customer',
              { ...input, homeBranchId },
              principal,
              transaction,
            ),
          );
        }

        return { imported: created.length, data: created };
      },
    );
  }

  exportCustomers(principal: Principal, query: Queries.CustomerQueryDto) {
    return this.transactions.run(
      this.branchPrincipal(principal, query),
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['Customer']!;
        const model = resource.model;

        const { baseQuery, extra } = await this.customerFilters(principal, query, transaction);

        return this.core.csv(
          model,
          (await this.core.list(model, principal, baseQuery, extra, transaction, true)) as Row[],
          principal,
        );
      },
    );
  }

  listCustomers(principal: Principal, query: Queries.CustomerQueryDto) {
    return this.transactions.run(
      this.branchPrincipal(principal, query),
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['Customer']!;
        const model = resource.model;

        const { baseQuery, extra, statsFor } = await this.customerFilters(
          principal,
          query,
          transaction,
        );
        const result = await this.core.list(model, principal, baseQuery, extra, transaction);
        const page = result as PaginatedResult<Row>;

        return new PaginatedResult(
          page.data.map((customer) => ({
            ...customer,
            ...statsFor(customer),
          })),
          page.meta,
        );
      },
    );
  }

  createCustomer(
    principal: Principal,
    body: Dto.CreateCustomerDto,
    scope: Queries.CustomerLocationQueryDto = {},
  ) {
    return this.transactions.run(
      this.branchPrincipal(principal, scope),
      { body },
      {
        write: true,
        audit: { action: 'customers.createCustomer', resource: 'Customer', model: 'Customer' },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        assertEditableCustomer(body);

        const homeBranchId = body.homeBranchId ?? principal.branchId ?? undefined;

        return this.catalogRules.create(
          'Customer',
          { ...body, homeBranchId },
          principal,
          transaction,
        );
      },
    );
  }

  listCustomerReturns(principal: Principal, id: string, query: Queries.SaleReturnQueryDto) {
    return this.transactions.run(
      this.branchPrincipal(principal, query),
      { params: { id }, query },
      { write: false },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const id = params.id!;
        const customer = await this.getScopedCustomer(id, principal, transaction);
        const [linkedModel, filter] = ['SaleReturn', { orders: customerOrderFilter(customer) }]!;

        return this.core.list(linkedModel, principal, query, filter, transaction);
      },
    );
  }

  getCustomerSummary(
    principal: Principal,
    id: string,
    scope: Queries.CustomerLocationQueryDto = {},
  ) {
    return this.transactions.run(
      this.branchPrincipal(principal, scope),
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;

        const customer = await this.getScopedCustomer(id, principal, transaction);
        const orders = await this.core.rows(
          'Order',
          principal,
          customerOrderFilter(customer),
          transaction,
        );
        const purchases = await this.core.rows(
          'Purchase',
          principal,
          { id: { in: [] } },
          transaction,
        );

        return {
          orders: orders.length,
          completedSales: sum(
            orders.filter((row) => row.status === 'COMPLETED'),
            'totalAmount',
          ),
          purchases: purchases.length,
          completedPurchases: sum(
            purchases.filter((row) => row.status === 'COMPLETED'),
            'totalAmount',
          ),
        };
      },
    );
  }

  updateCustomerStatus(
    principal: Principal,
    id: string,
    body: Dto.UpdateCustomerStatusDto,
    scope: Queries.CustomerLocationQueryDto = {},
  ) {
    return this.transactions.run(
      this.branchPrincipal(principal, scope),
      { params: { id }, body },
      {
        write: true,
        audit: {
          action: 'customers.updateCustomerStatus',
          resource: 'Customer',
          model: 'Customer',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Customer']!;
        const model = resource.model;
        const id = params.id!;

        assertEditableCustomer(await this.getScopedCustomer(id, principal, transaction));
        const data = validate(model, body, ['status'], ['status']);

        return this.core.safe(
          await this.core.model(model, transaction).update({ where: { id }, data }),
        );
      },
    );
  }

  listCustomerOrders(principal: Principal, id: string, query: Queries.OrderQueryDto) {
    return this.transactions.run(
      this.branchPrincipal(principal, query),
      { params: { id }, query },
      { write: false },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const id = params.id!;
        const customer = await this.getScopedCustomer(id, principal, transaction);
        const page = (await this.core.list(
          'Order',
          principal,
          { ...query, sort: query.sort ?? 'orderDate' },
          customerOrderFilter(customer),
          transaction,
        )) as PaginatedResult<Row>;

        if (!page.data.length) {
          return page;
        }

        const details = await transaction.order.findMany({
          where: {
            AND: [
              this.core.scope('Order', principal),
              { id: { in: page.data.map((order) => String(order.id)) } },
            ],
          },
          select: {
            id: true,
            branches: { select: { name: true } },
            orderItems: {
              orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
              select: { id: true, itemName: true, quantity: true },
            },
            payments: { where: { status: 'COMPLETED' }, select: { method: true } },
          },
        });
        const byId = new Map(details.map((order) => [order.id, order]));

        return new PaginatedResult(
          page.data.map((order) => {
            const detail = byId.get(String(order.id));

            return {
              ...order,
              branchName: detail?.branches.name ?? null,
              items:
                detail?.orderItems.map((item) => ({
                  ...item,
                  quantity: item.quantity.toString(),
                })) ?? [],
              paymentMethods: [...new Set(detail?.payments.map(({ method }) => method))],
            };
          }),
          page.meta,
        );
      },
    );
  }

  getCustomer(principal: Principal, id: string, scope: Queries.CustomerLocationQueryDto = {}) {
    return this.transactions.run(
      this.branchPrincipal(principal, scope),
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;
        const row = await this.getScopedCustomer(id, principal, transaction);

        if (row.code !== WALK_IN_CODE) {
          return this.core.safe(row);
        }

        const where = { AND: [this.core.scope('Order', principal), customerOrderFilter(row)] };
        const [orderCount, completed] = await Promise.all([
          transaction.order.count({ where }),
          transaction.order.aggregate({
            where: { AND: [where, { status: 'COMPLETED' }] },
            _sum: { totalAmount: true },
          }),
        ]);

        return {
          ...this.core.safe(row),
          orderCount,
          totalSpent: decimal(completed._sum.totalAmount ?? 0).toNumber(),
        };
      },
    );
  }

  updateCustomer(
    principal: Principal,
    id: string,
    body: Dto.UpdateCustomerDto,
    scope: Queries.CustomerLocationQueryDto = {},
  ) {
    return this.transactions.run(
      this.branchPrincipal(principal, scope),
      { params: { id }, body },
      {
        write: true,
        audit: { action: 'customers.updateCustomer', resource: 'Customer', model: 'Customer' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Customer']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.getScopedCustomer(id, principal, transaction);

        assertEditableCustomer(row);
        assertEditableCustomer(body);
        await this.assertStaffCanEdit(principal, row, transaction);
        const data = validate(
          model,
          body,
          resource.fields.filter(
            (field) => !['roleId', 'branchId'].includes(field) || model !== 'User',
          ),
        );

        if (
          principal.branchId &&
          data.homeBranchId !== undefined &&
          data.homeBranchId !== principal.branchId
        ) {
          throw forbidden('LOCATION_SCOPE', 'Hãy đổi chi nhánh của khách hàng từ phạm vi tổng.');
        }

        if (!Object.keys(data).length) {
          invalid('Provide at least one editable field');
        }

        await this.core.references(model, data, principal, transaction);
        await this.catalogRules.validateCombined(
          model,
          { ...row, ...data },
          principal,
          transaction,
        );

        return this.core.safe(
          await this.core.model(model, transaction).update({ where: { id }, data }),
        );
      },
    );
  }
}
