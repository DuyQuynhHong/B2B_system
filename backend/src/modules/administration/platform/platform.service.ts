import { Injectable } from '@nestjs/common';
import { conflict } from '../../../common/http-errors.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal } from '../../retail/retail.types.js';
import { invalid, validate } from '../../retail/retail.validation.js';
import { SubscriptionPolicy } from '../../retail/subscription-policy.service.js';
import * as Dto from './platform.dto.js';
import * as Queries from './platform.query.dto.js';
const PLAN_FIELDS = [
  'code',
  'name',
  'billingCycle',
  'price',
  'currency',
  'maxBranches',
  'maxWarehouses',
  'maxProducts',
  'maxEmployees',
  'featureCodes',
];

@Injectable()
export class PlatformService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly subscriptionPolicy: SubscriptionPolicy,
  ) {}

  listPlatformSubscriptionPlans(principal: Principal, query: Queries.SubscriptionPlanQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, platform: true },
      async (context, transaction) => {
        this.subscriptionPolicy.assertPlatform(context.principal);
        const { principal, query } = context;
        const model = 'SubscriptionPlan';

        return this.core.list(model, principal, query, {}, transaction);
      },
    );
  }

  createPlatformSubscriptionPlan(
    principal: Principal,
    body: Dto.CreatePlatformSubscriptionPlanDto,
  ) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        platform: true,
        audit: {
          action: 'platform.createPlatformSubscriptionPlan',
          resource: 'SubscriptionPlan',
          model: 'SubscriptionPlan',
        },
      },
      async (context, transaction) => {
        this.subscriptionPolicy.assertPlatform(context.principal);
        const { body } = context;
        const data = validate('SubscriptionPlan', body, PLAN_FIELDS, [
          'code',
          'name',
          'billingCycle',
          'price',
          'maxBranches',
          'maxWarehouses',
          'maxProducts',
          'maxEmployees',
        ]);

        if (data.currency && !/^[A-Z]{3}$/.test(String(data.currency))) {
          invalid('currency must be an uppercase three-letter code');
        }

        if (String(data.code).toUpperCase() === 'TRIAL') {
          invalid('TRIAL is reserved for registration');
        }

        return this.core.model('SubscriptionPlan', transaction).create({ data });
      },
    );
  }

  listPlatformBusinesses(principal: Principal, query: Queries.BusinessQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, platform: true },
      async (context, transaction) => {
        this.subscriptionPolicy.assertPlatform(context.principal);
        const { principal, query } = context;
        const model = 'Business';

        return this.core.list(model, principal, query, {}, transaction);
      },
    );
  }

  confirmSubscriptionPayment(
    principal: Principal,
    id: string,
    body: Dto.ConfirmSubscriptionPaymentDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        platform: true,
        audit: {
          action: 'platform.confirmSubscriptionPayment',
          resource: 'SubscriptionPayment',
          model: 'SubscriptionPayment',
        },
      },
      async (context, transaction) => {
        this.subscriptionPolicy.assertPlatform(context.principal);

        return this.subscriptionPolicy.reviewSubscriptionPayment(context, transaction, 'confirm');
      },
    );
  }

  rejectSubscriptionPayment(
    principal: Principal,
    id: string,
    body: Dto.RejectSubscriptionPaymentDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        platform: true,
        audit: {
          action: 'platform.rejectSubscriptionPayment',
          resource: 'SubscriptionPayment',
          model: 'SubscriptionPayment',
        },
      },
      async (context, transaction) => {
        this.subscriptionPolicy.assertPlatform(context.principal);

        return this.subscriptionPolicy.reviewSubscriptionPayment(context, transaction, 'reject');
      },
    );
  }

  updatePlatformSubscriptionPlanStatus(
    principal: Principal,
    id: string,
    body: Dto.UpdatePlatformSubscriptionPlanStatusDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        platform: true,
        audit: {
          action: 'platform.updatePlatformSubscriptionPlanStatus',
          resource: 'SubscriptionPlan',
          model: 'SubscriptionPlan',
        },
      },
      async (context, transaction) => {
        this.subscriptionPolicy.assertPlatform(context.principal);
        const { params, principal, body } = context;
        const model = 'SubscriptionPlan';

        await this.core.get(model, params.id!, principal, transaction);
        const data = validate(model, body, ['status'], ['status']);

        return this.core.model(model, transaction).update({ where: { id: params.id! }, data });
      },
    );
  }

  updatePlatformSubscriptionPlan(
    principal: Principal,
    id: string,
    body: Dto.UpdatePlatformSubscriptionPlanDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        platform: true,
        audit: {
          action: 'platform.updatePlatformSubscriptionPlan',
          resource: 'SubscriptionPlan',
          model: 'SubscriptionPlan',
        },
      },
      async (context, transaction) => {
        this.subscriptionPolicy.assertPlatform(context.principal);
        const { params, principal, body } = context;
        const data = validate(
          'SubscriptionPlan',
          body,
          PLAN_FIELDS.filter((field) => field !== 'code'),
          [],
        );

        if (data.currency && !/^[A-Z]{3}$/.test(String(data.currency))) {
          invalid('currency must be an uppercase three-letter code');
        }

        await this.core.get('SubscriptionPlan', params.id!, principal, transaction);

        return this.core
          .model('SubscriptionPlan', transaction)
          .update({ where: { id: params.id! }, data });
      },
    );
  }

  updatePlatformBusinessStatus(
    principal: Principal,
    id: string,
    body: Dto.UpdatePlatformBusinessStatusDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        platform: true,
        audit: {
          action: 'platform.updatePlatformBusinessStatus',
          resource: 'Business',
          model: 'Business',
        },
      },
      async (context, transaction) => {
        this.subscriptionPolicy.assertPlatform(context.principal);
        const { params, principal, body } = context;
        const model = 'Business';

        await this.core.get(model, params.id!, principal, transaction);
        const data = validate(model, body, ['status'], ['status']);

        if (data.status === 'INACTIVE') {
          if (params.id! === principal.businessId) {
            throw conflict(
              'SELF_DEACTIVATION',
              'Platform administrators cannot deactivate their own business',
            );
          }

          await transaction.authSession.updateMany({
            where: { businessId: params.id!, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }

        return this.core.model(model, transaction).update({ where: { id: params.id! }, data });
      },
    );
  }

  getPlatformBusiness(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, platform: true },
      async (context, transaction) => {
        this.subscriptionPolicy.assertPlatform(context.principal);
        const { params, principal } = context;
        const model = 'Business';

        return this.core.get(model, params.id!, principal, transaction);
      },
    );
  }
}
