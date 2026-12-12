import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { CashSettlement } from '../../../../generated/prisma/client.js';
import { conflict, notFound } from '../../../common/http-errors.js';
import { businessDate } from '../../../common/request-validation.js';
import { CashSettlementCalculator } from '../../retail/cash-settlement-calculator.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row, Transaction } from '../../retail/retail.types.js';
import {
  allow,
  decimal,
  invalid,
  requiredString,
  text,
  timestamp,
} from '../../retail/retail.validation.js';
import * as Dto from './cash-settlements.dto.js';
import * as Queries from './cash-settlements.query.dto.js';

@Injectable()
export class CashSettlementsService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly cashCalculator: CashSettlementCalculator,
    private readonly core: RetailCore,
  ) {}

  previewSettlement(principal: Principal, query: Queries.SettlementPreviewQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FINANCE' },
      async (context, transaction) => {
        const { principal, query } = context;
        const branchId = await this.cashCalculator.branch(principal, query.branchId, transaction);
        const start = query.from
          ? this.cashCalculator.dateBoundary(query.from, 'from')
          : new Date(`${businessDate().toISOString().slice(0, 10)}T00:00:00+07:00`);
        const end = query.to ? this.cashCalculator.dateBoundary(query.to, 'to') : new Date();

        return this.cashCalculator.preview(
          principal,
          branchId,
          start,
          end,
          decimal(query.openingCash ?? 0),
          transaction,
        );
      },
    );
  }

  exportSettlements(principal: Principal, query: Queries.CashSettlementQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FINANCE' },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.csv(
          'CashSettlement',
          (await this.core.list(
            'CashSettlement',
            principal,
            query,
            {},
            transaction,
            true,
          )) as Row[],
          principal,
        );
      },
    );
  }

  getTodaySettlements(principal: Principal, query: Queries.TodaySettlementsQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FINANCE' },
      async (context, transaction) => {
        const { principal, query } = context;
        const branchId = query.branchId
          ? await this.cashCalculator.branch(principal, query.branchId, transaction)
          : undefined;
        const now = new Date();
        const settlements = await transaction.cashSettlement.findMany({
          where: {
            businessId: principal.businessId,
            branchId,
            branches: { ...this.core.scope('Branch', principal), status: 'ACTIVE' },
            settlementDate: businessDate(now),
          },
          orderBy: { periodStart: 'desc' },
        });

        return Promise.all(
          settlements.map((settlement) =>
            this.withCurrentCash(principal, settlement, now, transaction),
          ),
        );
      },
    );
  }

  listSettlements(principal: Principal, query: Queries.CashSettlementQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FINANCE' },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.list('CashSettlement', principal, query, {}, transaction);
      },
    );
  }

  createSettlement(principal: Principal, body: Dto.CreateSettlementDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'FINANCE',
        audit: {
          action: 'cash-settlements.createSettlement',
          resource: 'CashSettlement',
          model: 'CashSettlement',
        },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        allow(body, ['branchId', 'code', 'periodStart', 'periodEnd', 'openingCash', 'note']);
        const branchId = await this.cashCalculator.branch(principal, body.branchId, transaction);
        const previous = await transaction.cashSettlement.findFirst({
          where: { businessId: principal.businessId, branchId, status: 'CLOSED' },
          orderBy: { periodEnd: 'desc' },
        });
        const start = body.periodStart
          ? timestamp(body.periodStart, 'periodStart')
          : (previous?.periodEnd ??
            new Date(`${businessDate().toISOString().slice(0, 10)}T00:00:00+07:00`));
        const end = body.periodEnd
          ? timestamp(body.periodEnd, 'periodEnd')
          : new Date(start.getTime() + 86400000);

        if (end <= start || end.getTime() - start.getTime() > 31 * 86400000 || start > new Date()) {
          invalid('Invalid settlement period');
        }

        const overlap = await transaction.cashSettlement.count({
          where: {
            businessId: principal.businessId,
            branchId,
            periodStart: { lt: end },
            periodEnd: { gt: start },
          },
        });

        if (overlap) {
          throw conflict('SETTLEMENT_OVERLAP', 'Another settlement overlaps this period');
        }

        const openingCash = decimal(body.openingCash ?? previous?.actualCash ?? 0);

        if (openingCash.lt(0)) {
          invalid('openingCash cannot be negative');
        }

        return this.core.model('CashSettlement', transaction).create({
          data: {
            businessId: principal.businessId,
            branchId,
            userId: principal.userId,
            code:
              body.code === undefined
                ? `CS_${randomUUID().slice(0, 8).toUpperCase()}`
                : requiredString(body, 'code', 50),
            settlementDate: businessDate(start),
            periodStart: start,
            periodEnd: end,
            openingCash,
            note: body.note === undefined ? undefined : requiredString(body, 'note', 10000),
          },
        });
      },
    );
  }

  closeSettlement(principal: Principal, id: string, body: Dto.CloseSettlementDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'FINANCE',
        audit: {
          action: 'cash-settlements.closeSettlement',
          resource: 'CashSettlement',
          model: 'CashSettlement',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;

        allow(body, ['actualCash', 'periodEnd', 'note']);
        const settlement = await this.core.get('CashSettlement', id!, principal, transaction);

        if (settlement.status === 'CLOSED') {
          return settlement;
        }

        const start = new Date(String(settlement.periodStart));
        const plannedEnd = new Date(String(settlement.periodEnd));
        const end = body.periodEnd
          ? timestamp(body.periodEnd, 'periodEnd')
          : new Date(Math.min(Date.now(), plannedEnd.getTime()));

        if (end <= start || end > new Date() || end > plannedEnd) {
          invalid('Closing periodEnd must be after start and no later than now or the planned end');
        }

        if (body.actualCash === undefined || decimal(body.actualCash).lt(0)) {
          invalid('actualCash is required and cannot be negative');
        }

        const preview = await this.cashCalculator.preview(
          principal,
          text(settlement, 'branchId'),
          start,
          end,
          decimal(settlement.openingCash),
          transaction,
        );

        return transaction.cashSettlement.update({
          where: { id },
          data: {
            actualCash: decimal(body.actualCash),
            systemCash: preview.systemCash,
            periodEnd: end,
            status: 'CLOSED',
            closedAt: new Date(),
            ...(body.note === undefined ? {} : { note: requiredString(body, 'note', 10000) }),
          },
        });
      },
    );
  }

  getSettlement(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'FINANCE' },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;

        const settlement = await transaction.cashSettlement.findFirst({
          where: {
            id,
            businessId: principal.businessId,
            branches: this.core.scope('Branch', principal),
          },
        });

        if (!settlement) {
          throw notFound(
            'RESOURCE_NOT_FOUND',
            'CashSettlement was not found in your permitted scope',
          );
        }

        return this.withCurrentCash(principal, settlement, new Date(), transaction);
      },
    );
  }

  private async withCurrentCash(
    principal: Principal,
    settlement: CashSettlement,
    now: Date,
    transaction: Transaction,
  ) {
    if (settlement.status !== 'OPEN') {
      return settlement;
    }

    const end = new Date(Math.min(now.getTime(), settlement.periodEnd.getTime()));

    if (end <= settlement.periodStart) {
      return { ...settlement, systemCash: settlement.openingCash };
    }

    const { systemCash } = await this.cashCalculator.preview(
      principal,
      settlement.branchId,
      settlement.periodStart,
      end,
      settlement.openingCash,
      transaction,
    );

    return { ...settlement, systemCash };
  }
}
