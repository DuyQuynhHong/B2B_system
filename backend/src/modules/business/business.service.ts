import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { badRequest, serviceUnavailable } from '../../common/http-errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthPrincipal } from '../identity/auth.types.js';
import { UpdateBusinessDto } from './business.dto.js';

interface PlanSnapshot {
  version: number;
  code: string;
  name: string;
  maxBranches: number;
  maxWarehouses: number;
  maxProducts: number;
  maxEmployees: number;
  featureCodes: string[];
}

function planSnapshot(value: Prisma.JsonValue): PlanSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw serviceUnavailable('INVALID_SUBSCRIPTION', 'Subscription limits are unavailable');
  }

  const limits = ['maxBranches', 'maxWarehouses', 'maxProducts', 'maxEmployees'];

  if (
    value.version !== 1 ||
    typeof value.code !== 'string' ||
    typeof value.name !== 'string' ||
    !limits.every(
      (key) =>
        typeof value[key] === 'number' && Number.isSafeInteger(value[key]) && value[key]! >= 0,
    ) ||
    !Array.isArray(value.featureCodes) ||
    !value.featureCodes.every((feature) => typeof feature === 'string')
  ) {
    throw serviceUnavailable('INVALID_SUBSCRIPTION', 'Subscription limits are unavailable');
  }

  return value as unknown as PlanSnapshot;
}

@Injectable()
export class BusinessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  get(businessId: string) {
    return this.prisma.business.findUniqueOrThrow({ where: { id: businessId } });
  }

  update(principal: AuthPrincipal, dto: UpdateBusinessDto) {
    const businessId = principal.businessId;

    if (Object.values(dto).every((value) => value === undefined)) {
      throw badRequest('EMPTY_UPDATE', 'Provide business details to update');
    }

    if (
      dto.logoDataUrl &&
      Buffer.byteLength(dto.logoDataUrl.split(',')[1] ?? '', 'base64') > 5_000_000
    ) {
      throw badRequest('LOGO_TOO_LARGE', 'Store logo must be at most 5 MB');
    }

    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM businesses WHERE id = ${businessId}::uuid FOR UPDATE`;
      const before = await transaction.business.findUniqueOrThrow({ where: { id: businessId } });
      const after = await transaction.business.update({
        where: { id: businessId },
        data: { ...dto },
      });

      await this.audit.record(transaction, principal, {
        action: 'business.update',
        resource: 'Business',
        resourceId: businessId,
        before,
        after,
        input: dto,
      });

      return after;
    });
  }

  async usage(businessId: string) {
    const [branches, warehouses, products, employees] = await this.prisma.$transaction(
      [
        this.prisma.branch.count({ where: { businessId } }),
        this.prisma.warehouse.count({ where: { businessId, branchId: null } }),
        this.prisma.product.count({ where: { businessId } }),
        this.prisma.user.count({ where: { businessId } }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );

    return { branches, warehouses, products, employees };
  }

  async limits(businessId: string) {
    const subscription =
      (await this.prisma.subscription.findFirst({
        where: { businessId, status: { in: ['TRIAL', 'ACTIVE'] } },
        orderBy: { startAt: 'desc' },
      })) ??
      (await this.prisma.subscription.findFirst({
        where: { businessId },
        orderBy: { startAt: 'desc' },
      }));

    if (!subscription) {
      throw serviceUnavailable('SUBSCRIPTION_MISSING', 'Subscription limits are unavailable');
    }

    const snapshot = planSnapshot(subscription.planSnapshot);
    const now = new Date();
    const expired =
      subscription.endAt <= now ||
      (subscription.status === 'TRIAL' &&
        subscription.trialEndsAt !== null &&
        subscription.trialEndsAt <= now);
    const active =
      ['TRIAL', 'ACTIVE'].includes(subscription.status) && !expired && subscription.startAt <= now;

    return {
      subscriptionId: subscription.id,
      status:
        expired && ['TRIAL', 'ACTIVE'].includes(subscription.status)
          ? 'EXPIRED'
          : subscription.status,
      active,
      startAt: subscription.startAt,
      endAt: subscription.endAt,
      planCode: snapshot.code,
      planName: snapshot.name,
      maxBranches: snapshot.maxBranches,
      maxWarehouses: snapshot.maxWarehouses,
      maxProducts: snapshot.maxProducts,
      maxEmployees: snapshot.maxEmployees,
      featureCodes: snapshot.featureCodes,
    };
  }
}
