import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { conflict } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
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

        return this.core.list(model, principal, query, {}, transaction);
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
        const ledger = await transaction.supplierLedgerEntry.aggregate({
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
          currentDebt: String(ledger._sum.amount ?? 0),
        };
      },
    );
  }

  getSupplierLedger(principal: Principal, id: string, query: Queries.SupplierLedgerQueryDto) {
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

        return {
          ...paginate(entries, total, page, limit),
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
          resource: 'SupplierLedgerEntry',
          model: 'SupplierLedgerEntry',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const supplierId = text(params, 'id');
        const branchId = text(body, 'branchId');
        const idempotencyKey = text(body, 'idempotencyKey');
        const note = typeof body.note === 'string' ? body.note : null;
        const supplier = await this.core.get('Supplier', supplierId, principal, transaction);
        const amount = positive(body.amount, 'amount');
        const branch = await this.core.reference('Branch', branchId, principal, transaction);
        const previous = await transaction.supplierLedgerEntry.findFirst({
          where: {
            businessId: principal.businessId,
            supplierId,
            idempotencyKey,
          },
        });

        if (previous) {
          if (!decimal(previous.amount).abs().eq(amount)) {
            throw conflict('IDEMPOTENCY_CONFLICT', 'Payment key belongs to another amount');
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

        await this.core.cashPeriod(principal, text(branch, 'id'), new Date(), transaction);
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
            branchId: text(branch, 'id'),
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
