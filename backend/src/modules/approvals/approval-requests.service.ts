import { Injectable } from '@nestjs/common';
import {
  Prisma,
  type approval_entity_type,
  type approval_status,
} from '../../../generated/prisma/client.js';
import { paginate } from '../../common/paginated-result.js';
import { PrismaService } from '../../database/prisma.service.js';
import { PrismaWriteService } from '../../database/prisma-write.service.js';
import type { AuthenticatedUser } from '../identity/common/identity.types.js';
import { ApprovalRequestsQueryDto } from './approval-request.dto.js';
import { approvalRequestError } from './approval-request.errors.js';
import { mapApprovalRequest } from './approval-request.mapper.js';

type ApprovalTx = Prisma.TransactionClient;
type ProcessStatus = Extract<approval_status, 'APPROVED' | 'REJECTED'>;

@Injectable()
export class ApprovalRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly writes: PrismaWriteService,
  ) {}

  async list(query: ApprovalRequestsQueryDto, actor: AuthenticatedUser) {
    const canViewAll = actor.role === 'MANAGER' || actor.role === 'ADMIN';
    const requestedBy = canViewAll ? query.requestedBy : actor.id;
    const where: Prisma.approval_requestsWhereInput = {
      type: query.type,
      status: query.status,
      requested_by: requestedBy,
      created_at: this.dateRange(query.from, query.to),
    };
    const [rows, total] = await Promise.all([
      this.prisma.approval_requests.findMany({
        where,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.approval_requests.count({ where }),
    ]);

    return paginate(rows.map(mapApprovalRequest), total, query.page, query.limit);
  }

  async get(id: string, actor: AuthenticatedUser) {
    const request = await this.find(this.prisma, id);

    this.requireVisible(request.requested_by, actor);

    return mapApprovalRequest(request);
  }

  process(id: string, status: ProcessStatus, reason: string | undefined, actorId: string) {
    return this.writes.run(async (tx) => {
      const request = await this.lock(tx, id);

      this.requirePending(request.status);
      await this.updateReference(tx, request.type, request.reference_id, status, actorId);

      return mapApprovalRequest(
        await tx.approval_requests.update({
          where: { id },
          data: {
            status,
            reason: reason ?? request.reason,
            processed_at: new Date(),
            processed_by: actorId,
          },
        }),
      );
    });
  }

  cancel(id: string, reason: string | undefined, actor: AuthenticatedUser) {
    return this.writes.run(async (tx) => {
      const request = await this.lock(tx, id);

      if (actor.role !== 'MANAGER' && request.requested_by !== actor.id) {
        throw approvalRequestError('APPROVAL_REQUEST_CANCEL_FORBIDDEN');
      }

      this.requirePending(request.status);
      await this.cancelReference(tx, request.type, request.reference_id);

      return mapApprovalRequest(
        await tx.approval_requests.update({
          where: { id },
          data: {
            status: 'CANCELLED',
            reason: reason ?? request.reason,
            processed_at: new Date(),
            processed_by: actor.id,
          },
        }),
      );
    });
  }

  private async updateReference(
    tx: ApprovalTx,
    type: approval_entity_type,
    referenceId: string,
    status: ProcessStatus,
    actorId: string,
  ) {
    const approved = status === 'APPROVED';
    let result: { count: number };

    switch (type) {
      case 'STOCK_ADJUSTMENT':
        result = await tx.stock_adjustments.updateMany({
          where: { id: referenceId, status: 'PENDING_APPROVAL' },
          data: {
            status: approved ? 'APPROVED' : 'REJECTED',
            approved_by: approved ? actorId : null,
          },
        });
        break;
      case 'SALE_RETURN':
        result = await tx.sale_returns.updateMany({
          where: { id: referenceId, status: 'REQUESTED' },
          data: { status: approved ? 'APPROVED' : 'REJECTED' },
        });
        break;
      case 'DISCOUNT_POLICY':
        result = await tx.discount_policies.updateMany({
          where: { id: referenceId, status: 'DRAFT' },
          data: { status: approved ? 'ACTIVE' : 'DRAFT' },
        });
        break;
      case 'SALES_ORDER':
        result = await tx.sales_orders.updateMany({
          where: { id: referenceId, status: 'DRAFT' },
          data: { status: approved ? 'CONFIRMED' : 'DRAFT' },
        });
        break;
    }

    if (result.count !== 1) {
      throw approvalRequestError('APPROVAL_REFERENCE_INVALID_STATUS');
    }
  }

  private async cancelReference(tx: ApprovalTx, type: approval_entity_type, referenceId: string) {
    if (type !== 'STOCK_ADJUSTMENT') {
      await this.requireReference(tx, type, referenceId);

      return;
    }

    const result = await tx.stock_adjustments.updateMany({
      where: { id: referenceId, status: 'PENDING_APPROVAL' },
      data: { status: 'DRAFT', approved_by: null },
    });

    if (result.count !== 1) {
      throw approvalRequestError('APPROVAL_REFERENCE_INVALID_STATUS');
    }
  }

  private async requireReference(tx: ApprovalTx, type: approval_entity_type, referenceId: string) {
    const exists =
      type === 'SALE_RETURN'
        ? await tx.sale_returns.findUnique({ where: { id: referenceId }, select: { id: true } })
        : type === 'DISCOUNT_POLICY'
          ? await tx.discount_policies.findUnique({
              where: { id: referenceId },
              select: { id: true },
            })
          : await tx.sales_orders.findUnique({ where: { id: referenceId }, select: { id: true } });

    if (!exists) {
      throw approvalRequestError('APPROVAL_REFERENCE_NOT_FOUND');
    }
  }

  private dateRange(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
    if (!from && !to) {
      return undefined;
    }

    return {
      ...(from ? { gte: new Date(from) } : {}),
      ...(to ? { lte: new Date(to) } : {}),
    };
  }

  private async lock(tx: ApprovalTx, id: string) {
    const initial = await this.find(tx, id);
    const referenceId = initial.reference_id;

    // Same parent-first hierarchy as the document endpoints: order -> return
    // -> approval, or adjustment -> approval. Re-read after acquiring all locks.
    switch (initial.type) {
      case 'STOCK_ADJUSTMENT':
        await tx.$queryRaw`SELECT id FROM stock_adjustments WHERE id = ${referenceId}::uuid FOR UPDATE`;
        break;
      case 'SALE_RETURN': {
        const row = await tx.sale_returns.findUnique({
          where: { id: referenceId },
          select: { sales_order_id: true },
        });

        if (!row) {
          throw approvalRequestError('APPROVAL_REFERENCE_NOT_FOUND');
        }

        const orderId = row.sales_order_id;

        await tx.$queryRaw`SELECT id FROM sales_orders WHERE id = ${orderId}::uuid FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM sale_returns WHERE id = ${referenceId}::uuid FOR UPDATE`;
        break;
      }

      case 'SALES_ORDER':
        await tx.$queryRaw`SELECT id FROM sales_orders WHERE id = ${referenceId}::uuid FOR UPDATE`;
        break;
      case 'DISCOUNT_POLICY':
        await tx.$queryRaw`SELECT id FROM discount_policies WHERE id = ${referenceId}::uuid FOR UPDATE`;
        break;
    }

    await tx.$queryRaw`SELECT id FROM approval_requests WHERE id = ${id}::uuid FOR UPDATE`;

    return this.find(tx, id);
  }

  private async find(tx: ApprovalTx | PrismaService, id: string) {
    const request = await tx.approval_requests.findUnique({ where: { id } });

    if (!request) {
      throw approvalRequestError('APPROVAL_REQUEST_NOT_FOUND');
    }

    return request;
  }

  private requireVisible(requestedBy: string, actor: AuthenticatedUser) {
    if (actor.role !== 'MANAGER' && actor.role !== 'ADMIN' && requestedBy !== actor.id) {
      throw approvalRequestError('APPROVAL_REQUEST_VIEW_FORBIDDEN');
    }
  }

  private requirePending(status: approval_status) {
    if (status !== 'PENDING') {
      throw approvalRequestError('APPROVAL_REQUEST_INVALID_STATUS');
    }
  }
}
