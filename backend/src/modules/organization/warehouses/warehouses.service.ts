import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { conflict, forbidden, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import type { PageQueryDto } from '../../../common/request-validation.js';
import { isLocationScoped } from '../../identity/auth.types.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Transaction } from '../../retail/retail.types.js';
import { invalid, sum, validate } from '../../retail/retail.validation.js';
import * as Dto from './warehouses.dto.js';
import * as Queries from './warehouses.query.dto.js';

@Injectable()
export class WarehousesService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
  ) {}

  private async physicalWarehouse(id: string, principal: Principal, transaction: Transaction) {
    const warehouse = await this.core.get('Warehouse', id, principal, transaction);

    if (warehouse.branchId) {
      throw notFound('RESOURCE_NOT_FOUND', 'Không tìm thấy kho hàng.');
    }

    return warehouse;
  }

  deleteWarehouse(principal: Principal, id: string) {
    if (isLocationScoped(principal)) {
      throw forbidden('BRANCH_SCOPE', 'Chỉ tài khoản có phạm vi toàn chuỗi mới được xóa kho.');
    }

    return this.transactions.run(
      principal,
      { params: { id } },
      {
        write: true,
        audit: { action: 'warehouses.deleteWarehouse', resource: 'Warehouse', model: 'Warehouse' },
      },
      async (_, transaction) => {
        await this.physicalWarehouse(id, principal, transaction);

        try {
          await transaction.warehouse.delete({
            where: { businessId_id: { businessId: principal.businessId, id } },
          });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
            throw conflict('WAREHOUSE_IN_USE', 'Kho có dữ liệu liên quan và không thể xóa.');
          }

          throw error;
        }

        return { deleted: true };
      },
    );
  }

  listWarehouseUsers(principal: Principal, id: string, query: PageQueryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false },
      async (_, transaction) => {
        await this.physicalWarehouse(id, principal, transaction);
        const page = query.page ?? 1;
        const limit = query.limit ?? 20;
        const where = { AND: [this.core.scope('User', principal), { warehouseId: id }] };
        const rows = await transaction.user.findMany({
          where,
          select: { id: true, fullName: true, username: true },
          orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
          skip: (page - 1) * limit,
          take: limit,
        });
        const total = await transaction.user.count({ where });

        return paginate(rows, total, page, limit);
      },
    );
  }

  listWarehouses(principal: Principal, query: Queries.WarehouseQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['Warehouse']!;
        const model = resource.model;

        return this.core.list(model, principal, query, { branchId: null }, transaction);
      },
    );
  }

  createWarehouse(principal: Principal, body: Dto.CreateWarehouseDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        audit: { action: 'warehouses.createWarehouse', resource: 'Warehouse', model: 'Warehouse' },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        if (isLocationScoped(principal)) {
          throw forbidden('BRANCH_SCOPE', 'Chỉ tài khoản toàn chuỗi được quản lý kho hàng.');
        }

        if (body.branchId) {
          invalid(
            'Kho hàng là điểm tồn độc lập. Hãy dùng phiếu chuyển kho để cấp hàng cho chi nhánh.',
          );
        }

        return this.catalogRules.create('Warehouse', body, principal, transaction);
      },
    );
  }

  listBranchWarehouses(principal: Principal, branchId: string, query: Queries.WarehouseQueryDto) {
    return this.transactions.run(
      principal,
      { params: { branchId }, query },
      { write: false },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const id = params.id;
        const parentId = id ?? params.branchId!;
        const parent = 'Branch';

        await this.core.get(parent, parentId, principal, transaction);

        return paginate([], 0, Number(query.page ?? 1), Number(query.limit ?? 20));
      },
    );
  }

  listWarehouseInventory(principal: Principal, id: string, query: Queries.InventoryQueryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const resource = RESOURCES['Warehouse']!;
        const model = resource.model;
        const id = params.id!;
        const parentId = id ?? params.branchId!;
        const parent = model;

        await this.core.get(parent, parentId, principal, transaction);
        const [linkedModel, filter] = ['Inventory', { warehouseId: parentId }]!;

        return this.core.list(linkedModel, principal, query, filter, transaction);
      },
    );
  }

  getWarehouseSummary(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Warehouse']!;
        const model = resource.model;
        const id = params.id!;

        await this.core.get(model, id!, principal, transaction);
        const orders = await this.core.rows('Order', principal, { warehouseId: id }, transaction);
        const purchases = await this.core.rows(
          'Purchase',
          principal,
          { warehouseId: id },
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

  updateWarehouseStatus(principal: Principal, id: string, body: Dto.UpdateWarehouseStatusDto) {
    if (isLocationScoped(principal)) {
      throw forbidden('WAREHOUSE_SCOPE', 'Chỉ tài khoản toàn chuỗi được đổi trạng thái kho.');
    }

    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: {
          action: 'warehouses.updateWarehouseStatus',
          resource: 'Warehouse',
          model: 'Warehouse',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Warehouse']!;
        const model = resource.model;
        const id = params.id!;

        const warehouse = await this.physicalWarehouse(id, principal, transaction);
        const data = validate(model, body, ['status'], ['status']);

        await this.catalogRules.validateCombined(
          model,
          { ...warehouse, ...data },
          principal,
          transaction,
        );

        return this.core.safe(
          await this.core.model(model, transaction).update({ where: { id }, data }),
        );
      },
    );
  }

  moveWarehouseToBranch(_principal: Principal, _id: string, _body: Dto.MoveWarehouseToBranchDto) {
    throw conflict(
      'INDEPENDENT_WAREHOUSE',
      'Kho hàng là điểm tồn độc lập. Hãy dùng phiếu chuyển kho để cấp hàng cho chi nhánh.',
    );
  }

  getWarehouse(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;
        const row = await this.physicalWarehouse(id, principal, transaction);

        return this.core.safe(row);
      },
    );
  }

  updateWarehouse(principal: Principal, id: string, body: Dto.UpdateWarehouseDto) {
    if (isLocationScoped(principal)) {
      throw forbidden('WAREHOUSE_SCOPE', 'Chỉ tài khoản toàn chuỗi được cập nhật kho.');
    }

    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: { action: 'warehouses.updateWarehouse', resource: 'Warehouse', model: 'Warehouse' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Warehouse']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.physicalWarehouse(id, principal, transaction);

        if (
          body.status !== undefined &&
          body.status !== row.status &&
          !principal.permissions.includes('warehouses.status')
        ) {
          throw forbidden('PERMISSION_DENIED', 'Bạn không có quyền đổi trạng thái kho.');
        }

        const data = validate(
          model,
          body,
          resource.fields.filter((field) => field !== 'branchId'),
        );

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
