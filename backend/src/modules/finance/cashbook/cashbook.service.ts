import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { conflict } from '../../../common/http-errors.js';
import { CashSettlementCalculator } from '../../retail/cash-settlement-calculator.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row } from '../../retail/retail.types.js';
import {
  allow,
  decimal,
  invalid,
  positive,
  requiredString,
  sum,
  text,
  validate,
} from '../../retail/retail.validation.js';
import * as Dto from './cashbook.dto.js';
import * as Queries from './cashbook.query.dto.js';

@Injectable()
export class CashbookService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly cashCalculator: CashSettlementCalculator,
  ) {}

  getCashbookSummary(principal: Principal, query: Queries.CashbookEntryQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FINANCE' },
      async (context, transaction) => {
        const { principal, query } = context;
        const rows = (await this.core.list(
          'CashbookEntry',
          principal,
          query,
          { status: 'POSTED' },
          transaction,
          true,
        )) as Row[];
        const income = sum(
          rows.filter((row) => row.type === 'INCOME'),
          'amount',
        );
        const expense = sum(
          rows.filter((row) => row.type === 'EXPENSE'),
          'amount',
        );

        return { income, expense, net: income.minus(expense) };
      },
    );
  }

  createCashExpense(principal: Principal, body: Dto.CreateCashExpenseDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'FINANCE',
        audit: {
          action: 'cashbook.createCashExpense',
          resource: 'CashbookEntry',
          model: 'CashbookEntry',
        },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const data = validate(
          'CashbookEntry',
          body,
          [
            'code',
            'branchId',
            'category',
            'amount',
            'method',
            'referenceType',
            'referenceId',
            'note',
            'occurredAt',
            'idempotencyKey',
          ],
          ['category', 'amount', 'method', 'idempotencyKey'],
        );
        const branchId = await this.cashCalculator.branch(principal, data.branchId, transaction);
        const key = requiredString(body, 'idempotencyKey', 120);
        const previous = await transaction.cashbookEntry.findFirst({
          where: { businessId: principal.businessId, idempotencyKey: key },
        });
        const type = 'EXPENSE';

        if (previous) {
          if (
            previous.branchId !== branchId ||
            previous.type !== type ||
            !previous.amount.eq(decimal(data.amount)) ||
            previous.method !== data.method
          ) {
            throw conflict('IDEMPOTENCY_CONFLICT', 'Cashbook key belongs to another request');
          }

          return previous;
        }

        positive(data.amount, 'amount');

        if (
          ['PAYMENT', 'REFUND', 'ORDER', 'SALE'].includes(String(data.referenceType).toUpperCase())
        ) {
          invalid(
            'Sales and refunds use their own ledgers; do not duplicate them in manual cashbook',
          );
        }

        const at = data.occurredAt ? new Date(String(data.occurredAt)) : new Date();

        if (at > new Date()) {
          invalid('occurredAt cannot be in the future');
        }

        await this.core.cashPeriod(principal, branchId, at, transaction);

        return this.core.model('CashbookEntry', transaction).create({
          data: {
            ...data,
            branchId,
            businessId: principal.businessId,
            createdBy: principal.userId,
            code: data.code ?? `CASH_${randomUUID().slice(0, 8).toUpperCase()}`,
            type,
            status: 'POSTED',
            occurredAt: at,
          },
        });
      },
    );
  }

  createCashIncome(principal: Principal, body: Dto.CreateCashIncomeDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'FINANCE',
        audit: {
          action: 'cashbook.createCashIncome',
          resource: 'CashbookEntry',
          model: 'CashbookEntry',
        },
      },
      async (context, transaction) => {
        const { principal, body } = context;
        const data = validate(
          'CashbookEntry',
          body,
          [
            'code',
            'branchId',
            'category',
            'amount',
            'method',
            'referenceType',
            'referenceId',
            'note',
            'occurredAt',
            'idempotencyKey',
          ],
          ['category', 'amount', 'method', 'idempotencyKey'],
        );
        const branchId = await this.cashCalculator.branch(principal, data.branchId, transaction);
        const key = requiredString(body, 'idempotencyKey', 120);
        const previous = await transaction.cashbookEntry.findFirst({
          where: { businessId: principal.businessId, idempotencyKey: key },
        });
        const type = 'INCOME';

        if (previous) {
          if (
            previous.branchId !== branchId ||
            previous.type !== type ||
            !previous.amount.eq(decimal(data.amount)) ||
            previous.method !== data.method
          ) {
            throw conflict('IDEMPOTENCY_CONFLICT', 'Cashbook key belongs to another request');
          }

          return previous;
        }

        positive(data.amount, 'amount');

        if (
          ['PAYMENT', 'REFUND', 'ORDER', 'SALE'].includes(String(data.referenceType).toUpperCase())
        ) {
          invalid(
            'Sales and refunds use their own ledgers; do not duplicate them in manual cashbook',
          );
        }

        const at = data.occurredAt ? new Date(String(data.occurredAt)) : new Date();

        if (at > new Date()) {
          invalid('occurredAt cannot be in the future');
        }

        await this.core.cashPeriod(principal, branchId, at, transaction);

        return this.core.model('CashbookEntry', transaction).create({
          data: {
            ...data,
            branchId,
            businessId: principal.businessId,
            createdBy: principal.userId,
            code: data.code ?? `CASH_${randomUUID().slice(0, 8).toUpperCase()}`,
            type,
            status: 'POSTED',
            occurredAt: at,
          },
        });
      },
    );
  }

  exportCashbook(principal: Principal, query: Queries.CashbookEntryQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FINANCE' },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.csv(
          'CashbookEntry',
          (await this.core.list('CashbookEntry', principal, query, {}, transaction, true)) as Row[],
          principal,
        );
      },
    );
  }

  listCashbook(principal: Principal, query: Queries.CashbookEntryQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FINANCE' },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.list('CashbookEntry', principal, query, {}, transaction);
      },
    );
  }

  cancelCashbookEntry(principal: Principal, id: string, body: Dto.CancelCashbookEntryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FINANCE',
        audit: {
          action: 'cashbook.cancelCashbookEntry',
          resource: 'CashbookEntry',
          model: 'CashbookEntry',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const row = await this.core.get('CashbookEntry', id, principal, transaction);

        allow(body, ['reason']);

        if (row.referenceType === 'SUPPLIER_PAYMENT') {
          throw conflict('SUPPLIER_PAYMENT_LINKED', 'Phiếu chi này đã ghi vào sổ công nợ.');
        }

        if (row.status === 'CANCELLED') {
          return row;
        }

        await this.core.cashPeriod(
          principal,
          text(row, 'branchId'),
          new Date(String(row.occurredAt)),
          transaction,
        );

        return transaction.cashbookEntry.update({
          where: { id },
          data: { status: 'CANCELLED', cancelledAt: new Date() },
        });
      },
    );
  }

  getCashbookEntry(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'FINANCE' },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;

        return this.core.get('CashbookEntry', id, principal, transaction);
      },
    );
  }

  updateCashbookEntry(principal: Principal, id: string, body: Dto.UpdateCashbookEntryDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FINANCE',
        audit: {
          action: 'cashbook.updateCashbookEntry',
          resource: 'CashbookEntry',
          model: 'CashbookEntry',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const row = await this.core.get('CashbookEntry', id, principal, transaction);

        this.core.assertState(row, ['POSTED']);
        await this.core.cashPeriod(
          principal,
          text(row, 'branchId'),
          new Date(String(row.occurredAt)),
          transaction,
        );
        const data = validate('CashbookEntry', body, ['category', 'note']);

        return this.core.model('CashbookEntry', transaction).update({ where: { id }, data });
      },
    );
  }
}
