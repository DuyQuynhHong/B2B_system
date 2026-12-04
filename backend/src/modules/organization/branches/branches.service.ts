import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { conflict, forbidden } from '../../../common/http-errors.js';
import { isLocationScoped } from '../../identity/auth.types.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal } from '../../retail/retail.types.js';
import { invalid, sum, validate } from '../../retail/retail.validation.js';
import * as Dto from './branches.dto.js';
import * as Queries from './branches.query.dto.js';

@Injectable()
export class BranchesService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
  ) {}

  deleteBranch(principal: Principal, id: string) {
    if (isLocationScoped(principal)) {
      throw forbidden(
        'BRANCH_SCOPE',
        'Chỉ tài khoản có phạm vi toàn chuỗi mới được xóa chi nhánh.',
      );
    }

    return this.transactions.run(
      principal,
      { params: { id } },
      {
        write: true,
        audit: { action: 'branches.deleteBranch', resource: 'Branch', model: 'Branch' },
      },
      async (_, transaction) => {
        const branch = await this.core.get('Branch', id, principal, transaction);
        const businessId = principal.businessId;
        const otherBranches = await transaction.branch.count({
          where: {
            businessId,
            id: { not: id },
            status: branch.status === 'ACTIVE' ? 'ACTIVE' : undefined,
          },
        });

        if (!otherBranches) {
          throw conflict('LAST_BRANCH', 'Cửa hàng phải giữ lại ít nhất một chi nhánh hoạt động.');
        }

        // Promotion branch links cascade on delete, so reject them before deleting the branch.
        const promotion = await transaction.promotionBranch.findFirst({
          where: { businessId, branchId: id },
          select: { branchId: true },
        });

        if (promotion) {
          throw conflict('BRANCH_IN_USE', 'Chi nhánh đang được sử dụng và không thể xóa.');
        }

        try {
          await transaction.warehouse.deleteMany({ where: { businessId, id, branchId: id } });
          await transaction.branch.delete({ where: { businessId_id: { businessId, id } } });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
            throw conflict(
              'BRANCH_IN_USE',
              'Chi nhánh có dữ liệu liên quan và không thể xóa. Bạn có thể ngừng hoạt động.',
            );
          }

          throw error;
        }

        return { deleted: true };
      },
    );
  }

  listBranches(principal: Principal, query: Queries.BranchQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['Branch']!;
        const model = resource.model;

        return this.core.list(model, principal, query, {}, transaction);
      },
    );
  }

  createBranch(principal: Principal, body: Dto.CreateBranchDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        audit: { action: 'branches.createBranch', resource: 'Branch', model: 'Branch' },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        if (isLocationScoped(principal)) {
          throw forbidden(
            'BRANCH_SCOPE',
            'Chỉ tài khoản có phạm vi toàn chuỗi mới được thêm chi nhánh.',
          );
        }

        return this.catalogRules.create('Branch', body, principal, transaction);
      },
    );
  }

  getBranchSummary(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Branch']!;
        const model = resource.model;
        const id = params.id!;

        await this.core.get(model, id!, principal, transaction);
        const orders = await this.core.rows('Order', principal, { branchId: id }, transaction);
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

  updateBranchStatus(principal: Principal, id: string, body: Dto.UpdateBranchStatusDto) {
    if (isLocationScoped(principal)) {
      throw forbidden('BRANCH_SCOPE', 'Chỉ tài khoản toàn chuỗi được đổi trạng thái chi nhánh.');
    }

    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: { action: 'branches.updateBranchStatus', resource: 'Branch', model: 'Branch' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Branch']!;
        const model = resource.model;
        const id = params.id!;

        await this.core.get(model, id!, principal, transaction);
        const data = validate(model, body, ['status'], ['status']);

        return this.core.safe(
          await this.core.model(model, transaction).update({ where: { id }, data }),
        );
      },
    );
  }

  listBranchUsers(principal: Principal, id: string, query: Queries.UserQueryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const resource = RESOURCES['Branch']!;
        const model = resource.model;
        const id = params.id!;
        const parentId = id ?? params.branchId!;
        const parent = model;

        await this.core.get(parent, parentId, principal, transaction);
        const [linkedModel, filter] = ['User', { branchId: parentId }]!;

        return this.core.list(linkedModel, principal, query, filter, transaction);
      },
    );
  }

  getBranch(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Branch']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id, principal, transaction);

        return this.core.safe(row);
      },
    );
  }

  updateBranch(principal: Principal, id: string, body: Dto.UpdateBranchDto) {
    if (isLocationScoped(principal)) {
      throw forbidden('BRANCH_SCOPE', 'Chỉ tài khoản toàn chuỗi được cập nhật chi nhánh.');
    }

    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: { action: 'branches.updateBranch', resource: 'Branch', model: 'Branch' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Branch']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id!, principal, transaction);

        if (
          body.status !== undefined &&
          body.status !== row.status &&
          !principal.permissions.includes('branches.status')
        ) {
          throw forbidden('PERMISSION_DENIED', 'Bạn không có quyền đổi trạng thái chi nhánh.');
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
