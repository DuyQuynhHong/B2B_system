import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { conflict, forbidden } from '../../../common/http-errors.js';
import { paginate, PaginatedResult } from '../../../common/paginated-result.js';
import { assignedLocation } from '../../identity/auth.types.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row } from '../../retail/retail.types.js';
import { decimal, invalid, positive, sum, text, validate } from '../../retail/retail.validation.js';
import * as Dto from './suppliers.dto.js';
import * as Queries from './suppliers.query.dto.js';

@Injectable()
export class SuppliersService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
  ) {}

  exportSuppliers(principal: Principal, query: Queries.SupplierQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['Supplier']!;
        const model = resource.model;

        return this.core.csv(
          model,
          (await this.core.list(model, principal, query, {}, transaction, true)) as Row[],
          principal,
        );
      },
    );
  }

  listSuppliers(principal: Principal, query: Queries.SupplierQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['Supplier']!;
        const model = resource.model;

        const result = await this.core.list(model, principal, query, {}, transaction);

        if (
          assignedLocation(principal) ||
          !(result instanceof PaginatedResult) ||
          result.data.length === 0
        ) {
          return result;
        }

        const balances = await transaction.supplierLedgerEntry.groupBy({
          by: ['supplierId'],
          where: {
            businessId: principal.businessId,
            supplierId: { in: result.data.map((supplier) => text(supplier, 'id')) },
          },
          _sum: { amount: true },
        });
        const balanceBySupplier = new Map(
          balances.map((balance) => [balance.supplierId, String(balance._sum.amount ?? 0)]),
        );

        return new PaginatedResult(
          result.data.map((supplier) => ({
            ...supplier,
            currentDebt: balanceBySupplier.get(text(supplier, 'id')) ?? '0',
          })),
          result.meta,
        );
      },
    );
  }

  createSupplier(principal: Principal, body: Dto.CreateSupplierDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        audit: { action: 'suppliers.createSupplier', resource: 'Supplier', model: 'Supplier' },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        return this.catalogRules.create('Supplier', body, principal, transaction);
      },
    );
  }

  listSupplierPurchases(principal: Principal, id: string, query: Queries.PurchaseQueryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false },
      async (context, transaction) => {
        const { principal, params, query } = context;
        const resource = RESOURCES['Supplier']!;
        const model = resource.model;
        const id = params.id!;
        const parentId = id ?? params.branchId!;
        const parent = model;

        await this.core.get(parent, parentId, principal, transaction);
        const [linkedModel, filter] = ['Purchase', { supplierId: parentId }]!;

        return this.core.list(linkedModel, principal, query, filter, transaction);
      },
    );
  }

  getSupplierSummary(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Supplier']!;
        const model = resource.model;
        const id = params.id!;

        await this.core.get(model, id!, principal, transaction);
        const orders = await this.core.rows('Order', principal, { id: { in: [] } }, transaction);
        const purchases = await this.core.rows(
          'Purchase',
          principal,
          { supplierId: id },
          transaction,
        );
        const ledger = assignedLocation(principal)
          ? null
          : await transaction.supplierLedgerEntry.aggregate({
              where: { businessId: principal.businessId, supplierId: id },
              _sum: { amount: true },
            });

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
          currentDebt: ledger ? String(ledger._sum.amount ?? 0) : undefined,
        };
      },
    );
  }

  getSupplierLedger(principal: Principal, id: string, query: Queries.SupplierLedgerQueryDto) {
    if (assignedLocation(principal)) {
      throw forbidden('LOCATION_SCOPE', 'Sổ công nợ nhà cung cấp thuộc phạm vi toàn chuỗi.');
    }

    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false },
      async (context, transaction) => {
        const { principal, params, query } = context;

        await this.core.get('Supplier', params.id!, principal, transaction);
        const page = Number(query.page ?? 1);
        const limit = Number(query.limit ?? 10);
        const where = {
          businessId: principal.businessId,
          supplierId: params.id!,
          ...(query.type ? { type: String(query.type) } : {}),
        };
        const [entries, total, balance] = await Promise.all([
          transaction.supplierLedgerEntry.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            skip: (page - 1) * limit,
            take: limit,
          }),
          transaction.supplierLedgerEntry.count({ where }),
          transaction.supplierLedgerEntry.aggregate({
            where: { businessId: principal.businessId, supplierId: params.id! },
            _sum: { amount: true },
          }),
        ]);
        const [creators, vouchers] = await Promise.all([
          transaction.user.findMany({
            where: {
              businessId: principal.businessId,
              id: { in: entries.map((entry) => entry.createdBy) },
            },
            select: { id: true, fullName: true },
          }),
          transaction.cashbookEntry.findMany({
            where: {
              businessId: principal.businessId,
              referenceType: 'SUPPLIER_PAYMENT',
              referenceId: {
                in: entries.filter((entry) => entry.type === 'PAYMENT').map((entry) => entry.id),
              },
            },
            select: { referenceId: true, code: true },
          }),
        ]);
        const creatorById = new Map(creators.map((creator) => [creator.id, creator.fullName]));
        const voucherById = new Map(vouchers.map((voucher) => [voucher.referenceId, voucher.code]));

        return {
          ...paginate(
            entries.map((entry) => ({
              ...entry,
              creatorName: creatorById.get(entry.createdBy) ?? null,
              referenceCode: voucherById.get(entry.id) ?? null,
            })),
            total,
            page,
            limit,
          ),
          currentDebt: String(balance._sum.amount ?? 0),
        };
      },
    );
  }

  paySupplierDebt(principal: Principal, id: string, body: Dto.PaySupplierDebtDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FINANCE',
        audit: {
          action: 'suppliers.paySupplierDebt',
          resource: 'Supplier',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const supplierId = text(params, 'id');
        const source = body.source ?? 'BRANCH';
        const idempotencyKey = text(body, 'idempotencyKey');
        const note = typeof body.note === 'string' ? body.note : null;
        const supplier = await this.core.get('Supplier', supplierId, principal, transaction);
        const amount = positive(body.amount, 'amount');
        let branchId: string | null = null;
        let warehouseId: string | null = null;

        if (source === 'SHOP') {
          if (principal.branchId) {
            throw forbidden('SHOP_CASH_FORBIDDEN', 'Bạn không có quyền chi từ quỹ chủ shop.');
          }

          if (body.branchId || body.warehouseId) {
            invalid('Quỹ chủ shop không đi kèm chi nhánh hoặc kho.');
          }
        } else if (source === 'WAREHOUSE') {
          if (!body.warehouseId || body.branchId) {
            invalid('Chọn đúng một két kho.');
          }

          const warehouse = await this.core.reference(
            'Warehouse',
            body.warehouseId,
            principal,
            transaction,
          );

          warehouseId = text(warehouse, 'id');
          branchId = typeof warehouse.branchId === 'string' ? warehouse.branchId : null;
        } else if (source === 'BRANCH') {
          if (!body.branchId || body.warehouseId) {
            invalid('Chọn đúng một két chi nhánh.');
          }

          const branch = await this.core.reference('Branch', body.branchId, principal, transaction);

          branchId = text(branch, 'id');
        } else {
          invalid('Nguồn thanh toán không hợp lệ.');
        }

        const previous = await transaction.supplierLedgerEntry.findFirst({
          where: {
            businessId: principal.businessId,
            supplierId,
            idempotencyKey,
          },
        });

        if (previous) {
          const voucher = await transaction.cashbookEntry.findFirst({
            where: { businessId: principal.businessId, idempotencyKey },
            select: { branchId: true, warehouseId: true },
          });

          if (
            !decimal(previous.amount).abs().eq(amount) ||
            !voucher ||
            voucher.branchId !== branchId ||
            voucher.warehouseId !== warehouseId
          ) {
            throw conflict(
              'IDEMPOTENCY_CONFLICT',
              'Yêu cầu thanh toán trùng mã nhưng khác nội dung.',
            );
          }

          return previous;
        }

        const aggregate = await transaction.supplierLedgerEntry.aggregate({
          where: { businessId: principal.businessId, supplierId },
          _sum: { amount: true },
        });
        const currentDebt = decimal(aggregate._sum.amount ?? 0);

        if (amount.gt(currentDebt)) {
          throw conflict(
            'PAYMENT_EXCEEDS_DEBT',
            'Payment amount exceeds the current supplier debt',
          );
        }

        if (source === 'BRANCH' && branchId) {
          await this.core.cashPeriod(principal, branchId, new Date(), transaction);
        }

        const balanceAfter = currentDebt.minus(amount);
        const ledgerEntry = await transaction.supplierLedgerEntry.create({
          data: {
            businessId: principal.businessId,
            supplierId,
            createdBy: principal.userId,
            type: 'PAYMENT',
            amount: amount.negated(),
            balanceAfter,
            referenceType: 'SUPPLIER_PAYMENT',
            idempotencyKey,
            note,
          },
        });
        const code = `SUPP_PAY_${randomUUID().slice(0, 8).toUpperCase()}`;

        await transaction.cashbookEntry.create({
          data: {
            businessId: principal.businessId,
            branchId,
            warehouseId,
            createdBy: principal.userId,
            code,
            type: 'EXPENSE',
            category: 'supplier_payment',
            amount,
            method: 'CASH',
            status: 'POSTED',
            referenceType: 'SUPPLIER_PAYMENT',
            referenceId: ledgerEntry.id,
            note: note ?? `Thanh toán công nợ ${text(supplier, 'name')}`,
            idempotencyKey,
          },
        });

        return { ...ledgerEntry, currentDebt: String(balanceAfter) };
      },
    );
  }

  updateSupplierStatus(principal: Principal, id: string, body: Dto.UpdateSupplierStatusDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: {
          action: 'suppliers.updateSupplierStatus',
          resource: 'Supplier',
          model: 'Supplier',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Supplier']!;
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

  getSupplier(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Supplier']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id, principal, transaction);

        return this.core.safe(row);
      },
    );
  }

  updateSupplier(principal: Principal, id: string, body: Dto.UpdateSupplierDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: { action: 'suppliers.updateSupplier', resource: 'Supplier', model: 'Supplier' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Supplier']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id!, principal, transaction);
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
