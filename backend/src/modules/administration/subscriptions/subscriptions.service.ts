import { Injectable } from '@nestjs/common';
import { conflict } from '../../../common/http-errors.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal } from '../../retail/retail.types.js';
import {
  allow,
  decimal,
  invalid,
  requiredString,
  text,
  validate,
} from '../../retail/retail.validation.js';
import { SubscriptionPolicy } from '../../retail/subscription-policy.service.js';
import { SubscriptionCheckoutService } from './subscription-checkout.service.js';
import * as Dto from './subscriptions.dto.js';
import * as Queries from './subscriptions.query.dto.js';

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly subscriptionPolicy: SubscriptionPolicy,
    private readonly checkout: SubscriptionCheckoutService,
  ) {}

  getCurrentSubscription(principal: Principal) {
    return this.transactions.run(
      principal,
      {},
      { write: false, requireSubscription: false },
      async (context, transaction) => {
        const { principal } = context;

        return transaction.subscription.findFirst({
          where: { businessId: principal.businessId, status: { in: ['TRIAL', 'ACTIVE'] } },
          orderBy: { startAt: 'desc' },
        });
      },
    );
  }

  listSubscriptionPlans(principal: Principal, query: Queries.SubscriptionPlanQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, requireSubscription: false },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.list(
          'SubscriptionPlan',
          principal,
          query,
          { status: 'ACTIVE' },
          transaction,
        );
      },
    );
  }

  listSubscriptions(principal: Principal, query: Queries.SubscriptionQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, requireSubscription: false },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.list('Subscription', principal, query, {}, transaction);
      },
    );
  }

  subscribe(principal: Principal, body: Dto.SubscribeDto, reservePayosCheckout = false) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        requireSubscription: false,
        audit: {
          action: 'subscriptions.subscribe',
          resource: 'Subscription',
          model: 'Subscription',
          resultKey: 'subscription',
        },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        allow(body, ['planId', 'method', 'referenceNo', 'idempotencyKey']);
        const key = requiredString(body, 'idempotencyKey', 120);
        const old = await transaction.subscriptionPayment.findFirst({
          where: { businessId: principal.businessId, idempotencyKey: key },
        });

        if (old) {
          const subscription = await transaction.subscription.findUniqueOrThrow({
            where: { id: old.subscriptionId },
          });

          if (body.planId && subscription.planId !== body.planId) {
            throw conflict(
              'IDEMPOTENCY_CONFLICT',
              'Subscription payment key belongs to a different request',
            );
          }

          return { subscription, payment: old, requiresConfirmation: old.status === 'PENDING' };
        }

        const plan = await this.core.reference(
          'SubscriptionPlan',
          body.planId,
          principal,
          transaction,
        );

        if (plan.code === 'TRIAL') {
          invalid('Trial may only be granted once during business registration');
        }

        const settings = await transaction.businessSetting.findUniqueOrThrow({
          where: { businessId: principal.businessId },
        });

        if (settings.currency !== plan.currency) {
          invalid('Plan currency must match business currency');
        }

        await this.subscriptionPolicy.fits(plan, principal, transaction);
        const now = new Date();
        const snapshot = {
          version: 1,
          code: plan.code,
          name: plan.name,
          currency: plan.currency,
          price: decimal(plan.price).toString(),
          billingCycle: plan.billingCycle,
          maxBranches: plan.maxBranches,
          maxWarehouses: plan.maxWarehouses,
          maxProducts: plan.maxProducts,
          maxEmployees: plan.maxEmployees,
          featureCodes: plan.featureCodes,
        };
        const free = decimal(plan.price).isZero();

        if (free) {
          await transaction.subscription.updateMany({
            where: { businessId: principal.businessId, status: { in: ['TRIAL', 'ACTIVE'] } },
            data: { status: 'CANCELLED', autoRenew: false },
          });
        }

        const subscription = await this.core.model('Subscription', transaction).create({
          data: {
            businessId: principal.businessId,
            planId: plan.id,
            startAt: now,
            endAt: this.subscriptionPolicy.endDate(now, String(plan.billingCycle)),
            status: free ? 'ACTIVE' : 'EXPIRED',
            planSnapshot: snapshot,
          },
        });

        if (free) {
          const activated = await transaction.subscription.update({
            where: { id: text(subscription, 'id') },
            data: {
              status: 'ACTIVE',
              startAt: now,
              endAt: this.subscriptionPolicy.endDate(now, String(plan.billingCycle)),
            },
          });

          return { subscription: activated, payment: null, requiresConfirmation: false };
        }

        const paymentInput = validate(
          'SubscriptionPayment',
          Object.fromEntries(
            Object.entries(body).filter(([field]) => ['method', 'referenceNo'].includes(field)),
          ),
          ['method', 'referenceNo'],
          ['method'],
        );
        const payment = await this.core.model('SubscriptionPayment', transaction).create({
          data: {
            ...paymentInput,
            businessId: principal.businessId,
            subscriptionId: subscription.id,
            amount: plan.price,
            currency: plan.currency,
            idempotencyKey: key,
            status: 'PENDING',
          },
        });

        if (reservePayosCheckout) {
          await this.checkout.reserve(principal, text(payment, 'id'), transaction);
        }

        return { subscription, payment, requiresConfirmation: true };
      },
    );
  }

  listSubscriptionPayments(
    principal: Principal,
    id: string,
    query: Queries.SubscriptionPaymentQueryDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id }, query },
      { write: false, requireSubscription: false },
      async (context, transaction) => {
        const { params, principal, query } = context;

        await this.core.get('Subscription', params.id!, principal, transaction);

        return this.core.list(
          'SubscriptionPayment',
          principal,
          query,
          { subscriptionId: params.id! },
          transaction,
        );
      },
    );
  }

  getSubscriptionPayment(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, requireSubscription: false },
      async (context, transaction) => {
        const { params, principal } = context;

        const payment = await this.core.get(
          'SubscriptionPayment',
          params.id!,
          principal,
          transaction,
        );
        const checkout = await transaction.subscriptionCheckout.findUnique({
          where: { paymentId: params.id! },
          select: { expiresAt: true },
        });

        return { ...payment, expiresAt: checkout?.expiresAt ?? null };
      },
    );
  }

  cancelSubscription(principal: Principal, id: string, body: Dto.CancelSubscriptionDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        requireSubscription: false,
        audit: {
          action: 'subscriptions.cancelSubscription',
          resource: 'Subscription',
          model: 'Subscription',
        },
      },
      async (context, transaction) => {
        const { params, principal, body } = context;

        await this.core.get('Subscription', params.id!, principal, transaction);
        allow(body, ['reason', 'immediate']);

        if (body.immediate !== undefined && typeof body.immediate !== 'boolean') {
          invalid('immediate must be boolean');
        }

        return transaction.subscription.update({
          where: { id: params.id! },
          data: {
            autoRenew: false,
            ...(body.immediate === true ? { status: 'CANCELLED' } : {}),
          },
        });
      },
    );
  }

  renewSubscription(principal: Principal, id: string, body: Dto.RenewSubscriptionDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        requireSubscription: false,
        audit: {
          action: 'subscriptions.renewSubscription',
          resource: 'Subscription',
          model: 'Subscription',
        },
      },
      async (context, transaction) => {
        const { params, principal, body } = context;

        allow(body, ['planId', 'method', 'referenceNo', 'idempotencyKey']);
        const key = requiredString(body, 'idempotencyKey', 120);
        const old = await transaction.subscriptionPayment.findFirst({
          where: { businessId: principal.businessId, idempotencyKey: key },
        });

        if (old) {
          const subscription = await transaction.subscription.findUniqueOrThrow({
            where: { id: old.subscriptionId },
          });

          if (
            old.subscriptionId !== params.id! ||
            (body.planId && subscription.planId !== body.planId)
          ) {
            throw conflict(
              'IDEMPOTENCY_CONFLICT',
              'Subscription payment key belongs to a different request',
            );
          }

          return { subscription, payment: old, requiresConfirmation: old.status === 'PENDING' };
        }

        const existing = await this.core.get('Subscription', params.id!, principal, transaction);
        const plan = await this.core.reference(
          'SubscriptionPlan',
          existing.planId,
          principal,
          transaction,
        );

        if (plan.code === 'TRIAL') {
          invalid('Trial may only be granted once during business registration');
        }

        const settings = await transaction.businessSetting.findUniqueOrThrow({
          where: { businessId: principal.businessId },
        });

        if (settings.currency !== plan.currency) {
          invalid('Plan currency must match business currency');
        }

        await this.subscriptionPolicy.fits(plan, principal, transaction);
        const now = new Date();
        const snapshot = {
          version: 1,
          code: plan.code,
          name: plan.name,
          currency: plan.currency,
          price: decimal(plan.price).toString(),
          billingCycle: plan.billingCycle,
          maxBranches: plan.maxBranches,
          maxWarehouses: plan.maxWarehouses,
          maxProducts: plan.maxProducts,
          maxEmployees: plan.maxEmployees,
          featureCodes: plan.featureCodes,
        };
        const free = decimal(plan.price).isZero();

        if (
          free &&
          existing &&
          ['ACTIVE', 'TRIAL'].includes(String(existing.status)) &&
          new Date(String(existing.endAt)) > now
        ) {
          return { subscription: existing, payment: null, requiresConfirmation: false };
        }

        if (free) {
          await transaction.subscription.updateMany({
            where: { businessId: principal.businessId, status: { in: ['TRIAL', 'ACTIVE'] } },
            data: { status: 'CANCELLED', autoRenew: false },
          });
        }

        const subscription =
          existing ??
          (await this.core.model('Subscription', transaction).create({
            data: {
              businessId: principal.businessId,
              planId: plan.id,
              startAt: now,
              endAt: this.subscriptionPolicy.endDate(now, String(plan.billingCycle)),
              status: free ? 'ACTIVE' : 'EXPIRED',
              planSnapshot: snapshot,
            },
          }));

        if (free) {
          const activated = await transaction.subscription.update({
            where: { id: text(subscription, 'id') },
            data: {
              status: 'ACTIVE',
              startAt: now,
              endAt: this.subscriptionPolicy.endDate(now, String(plan.billingCycle)),
            },
          });

          return { subscription: activated, payment: null, requiresConfirmation: false };
        }

        const paymentInput = validate(
          'SubscriptionPayment',
          Object.fromEntries(
            Object.entries(body).filter(([field]) => ['method', 'referenceNo'].includes(field)),
          ),
          ['method', 'referenceNo'],
          ['method'],
        );
        const payment = await this.core.model('SubscriptionPayment', transaction).create({
          data: {
            ...paymentInput,
            businessId: principal.businessId,
            subscriptionId: subscription.id,
            amount: plan.price,
            currency: plan.currency,
            idempotencyKey: key,
            status: 'PENDING',
          },
        });

        return { subscription, payment, requiresConfirmation: true };
      },
    );
  }

  getSubscriptionPlan(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, requireSubscription: false },
      async (context, transaction) => {
        const { params, principal } = context;

        return this.core.get('SubscriptionPlan', params.id!, principal, transaction);
      },
    );
  }

  getSubscription(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, requireSubscription: false },
      async (context, transaction) => {
        const { params, principal } = context;
        const subscription = await this.core.get(
          'Subscription',
          params.id!,
          principal,
          transaction,
        );

        return subscription;
      },
    );
  }
}
