import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { conflict, forbidden } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import type { PageQueryDto } from '../../../common/request-validation.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal } from '../../retail/retail.types.js';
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

  deleteWarehouse(principal: Principal, id: string) {
    if (principal.branchId) {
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
        await this.core.get('Warehouse', id, principal, transaction);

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
        await this.core.get('Warehouse', id, principal, transaction);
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

        return this.core.list(model, principal, query, {}, transaction);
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

        return this.catalogRules.create(
          'Warehouse',
          { ...body, branchId: body.branchId ?? principal.branchId ?? null },
          principal,
          transaction,
        );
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
        const [linkedModel, filter] = ['Warehouse', { branchId: parentId }]!;

        return this.core.list(linkedModel, principal, query, filter, transaction);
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

        const warehouse = await this.core.get(model, id!, principal, transaction);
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

  moveWarehouseToBranch(principal: Principal, id: string, body: Dto.MoveWarehouseToBranchDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: {
          action: 'warehouses.moveWarehouseToBranch',
          resource: 'Warehouse',
          model: 'Warehouse',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const warehouse = await this.core.get('Warehouse', id!, principal, transaction);
        const data = validate('Warehouse', body, ['branchId'], ['branchId']);

        await this.core.references('Warehouse', data, principal, transaction);
        const used = await transaction.inventoryTransaction.count({
          where: { businessId: principal.businessId, warehouseId: id },
        });

        if (used && warehouse.branchId !== data.branchId) {
          throw conflict(
            'WAREHOUSE_HAS_HISTORY',
            'A warehouse with inventory history cannot change branch',
          );
        }

        return this.core.model('Warehouse', transaction).update({ where: { id }, data });
      },
    );
  }

  getWarehouse(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Warehouse']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id, principal, transaction);

        return this.core.safe(row);
      },
    );
  }

  updateWarehouse(principal: Principal, id: string, body: Dto.UpdateWarehouseDto) {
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
        const row = await this.core.get(model, id!, principal, transaction);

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
          resource.fields.filter(
            (field) => !['roleId', 'branchId'].includes(field) || model !== 'User',
          ),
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
