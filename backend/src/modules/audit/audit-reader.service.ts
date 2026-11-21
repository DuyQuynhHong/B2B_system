import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { badRequest, forbidden } from '../../common/http-errors.js';
import { paginate } from '../../common/paginated-result.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { AuthPrincipal } from '../identity/auth.types.js';
import { AuditQueryDto } from './audit.query.dto.js';

@Injectable()
export class AuditReader {
  constructor(private readonly prisma: PrismaService) {}

  async list(principal: AuthPrincipal, query: AuditQueryDto) {
    if (principal.branchId && query.branchId && principal.branchId !== query.branchId) {
      throw forbidden('BRANCH_SCOPE', 'Cannot read audit records outside your branch');
    }

    if (query.from && query.to && new Date(query.from) > new Date(query.to)) {
      throw badRequest('INVALID_DATE_RANGE', 'from must not be later than to');
    }

    const where: Prisma.AuditLogWhereInput = {
      businessId: principal.businessId,
      branchId: principal.branchId ?? query.branchId,
      actorUserId: query.actorUserId,
      action: query.action,
      resource: query.resource,
      resourceId: query.resourceId,
      createdAt: {
        gte: query.from ? new Date(query.from) : undefined,
        lte: query.to ? new Date(query.to) : undefined,
      },
    };
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [rows, total] = await this.prisma.$transaction(
      [
        this.prisma.auditLog.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.auditLog.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );

    return paginate(rows, total, page, limit);
  }
}
