import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SubscriptionPayment } from '../../../generated/prisma/client.js';
import { conflict, forbidden } from '../../common/http-errors.js';
import { RetailCore } from './retail-core.service.js';
import type { OperationInput, Principal, Row, Transaction } from './retail.types.js';
import { allow, decimal, invalid, object, requiredString, uuid } from './retail.validation.js';

@Injectable()
export class SubscriptionPolicy {
  constructor(
    private readonly core: RetailCore,
    private readonly config: ConfigService,
  ) {}

  assertPlatform(principal: Principal) {
    const allowed = (this.config.get<string>('PLATFORM_ADMIN_USER_IDS') ?? '')
      .split(',')
      .map((value) => value.trim());

    if (!allowed.includes(principal.userId)) {
      throw forbidden(
        'PLATFORM_ADMIN_REQUIRED',
        'This action requires a configured platform administrator',
      );
    }
  }

  async reviewSubscriptionPayment(
    context: OperationInput,
    transaction: Transaction,
    decision: 'confirm' | 'reject',
  ) {
    const { principal, params, body } = context;

    uuid(params.id);
    const payment = await transaction.subscriptionPayment.findUnique({ where: { id: params.id } });

    if (!payment) {
      invalid('Subscription payment does not exist');
    }

    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${payment.businessId}, 0))::text`;
    const current = await transaction.subscriptionPayment.findUniqueOrThrow({
      where: { id: params.id },
    });

    if (current.status !== 'PENDING') {
      if (decision === 'confirm' && current.status === 'COMPLETED') {
        return {
          subscription: await transaction.subscription.findUniqueOrThrow({
            where: { id: current.subscriptionId },
          }),
          payment: current,
          confirmedBy: current.reviewedById,
        };
      }

      if (decision === 'confirm' || current.status !== 'FAILED') {
        throw conflict(
          'PAYMENT_ALREADY_REVIEWED',
          'The payment already has a different review decision',
        );
      }

      return current;
    }

    if (await transaction.subscriptionCheckout.findUnique({ where: { paymentId: current.id } })) {
      throw conflict('ONLINE_PAYMENT', 'Giao dịch trực tuyến được xác nhận qua kênh thanh toán.');
    }

    if (decision === 'reject') {
      allow(body, ['reason']);
      requiredString(body, 'reason', 2000);

      return transaction.subscriptionPayment.update({
        where: { id: current.id },
        data: {
          status: 'FAILED',
          reviewedById: principal.userId,
          reviewedAt: new Date(),
          rejectionReason: requiredString(body, 'reason', 2000),
        },
      });
    }

    allow(body, ['amount', 'referenceNo']);
    const referenceNo = requiredString(body, 'referenceNo', 200);

    if (!decimal(body.amount).eq(current.amount)) {
      invalid('Confirmed amount must match the subscription payment');
    }

    return this.activateConfirmedPayment(current, referenceNo, transaction, principal.userId);
  }

  async activateConfirmedPayment(
    current: SubscriptionPayment,
    referenceNo: string,
    transaction: Transaction,
    reviewerId?: string,
  ) {
    const subscription = await transaction.subscription.findUniqueOrThrow({
      where: { id: current.subscriptionId },
    });
    const snapshot = object(subscription.planSnapshot);

    await this.fits(snapshot, current, transaction);
    const now = new Date();
    const start =
      subscription.status === 'ACTIVE' && subscription.endAt > now ? subscription.endAt : now;

    await transaction.subscription.updateMany({
      where: {
        businessId: current.businessId,
        id: { not: subscription.id },
        status: { in: ['TRIAL', 'ACTIVE'] },
      },
      data: { status: 'CANCELLED', autoRenew: false },
    });
    const activated = await transaction.subscription.update({
      where: { id: subscription.id },
      data: {
        status: 'ACTIVE',
        ...(subscription.status === 'ACTIVE' && subscription.endAt > now ? {} : { startAt: now }),
        endAt: this.endDate(start, String(snapshot.billingCycle ?? 'MONTHLY')),
      },
    });
    const confirmed = await transaction.subscriptionPayment.update({
      where: { id: current.id },
      data: {
        status: 'COMPLETED',
        reviewedById: reviewerId ?? null,
        reviewedAt: now,
        referenceNo,
        paymentDate: now,
      },
    });

    return { subscription: activated, payment: confirmed, confirmedBy: reviewerId ?? null };
  }

  async fits(plan: Row, { businessId }: { businessId: string }, transaction: Transaction) {
    for (const [model, key] of [
      ['Branch', 'maxBranches'],
      ['Warehouse', 'maxWarehouses'],
      ['Product', 'maxProducts'],
      ['User', 'maxEmployees'],
    ]) {
      const maximum = plan[key!];

      if (typeof maximum !== 'number' || !Number.isSafeInteger(maximum) || maximum < -1) {
        invalid('Plan contains invalid limits');
      }

      if (maximum === -1) {
        continue;
      }

      const count = await this.core
        .model(model!, transaction)
        .count({ where: { businessId, ...(model === 'Warehouse' ? { branchId: null } : {}) } });

      if (count > maximum) {
        throw conflict('PLAN_LIMIT_TOO_SMALL', `${key} is below the current resource count`);
      }
    }
  }

  endDate(start: Date, cycle: string) {
    const month = start.getUTCMonth() + (cycle === 'YEARLY' ? 12 : 1);
    const last = new Date(Date.UTC(start.getUTCFullYear(), month + 1, 0)).getUTCDate();

    return new Date(
      Date.UTC(
        start.getUTCFullYear(),
        month,
        Math.min(start.getUTCDate(), last),
        start.getUTCHours(),
        start.getUTCMinutes(),
        start.getUTCSeconds(),
        start.getUTCMilliseconds(),
      ),
    );
  }
}
