import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { conflict, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import type { PageQueryDto } from '../../../common/request-validation.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { invalid } from '../../retail/retail.validation.js';
import type { StaffScheduleRequestDto } from './staff-workspace.dto.js';

function workDay(now: Date) {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

@Injectable()
export class StaffWorkspaceService {
  constructor(
    private readonly core: RetailCore,
    private readonly catalog: CatalogRules,
  ) {}

  private attendanceForDay(
    principal: AuthPrincipal,
    now: Date,
    transaction: Prisma.TransactionClient,
  ) {
    return transaction.staffAttendance.findFirst({
      where: {
        businessId: principal.businessId,
        userId: principal.userId,
        OR: [{ checkedOutAt: null }, { workDate: new Date(workDay(now)) }],
      },
      orderBy: { workDate: 'desc' },
    });
  }

  getAttendance(principal: AuthPrincipal) {
    return this.core.run(
      principal,
      (transaction) => this.attendanceForDay(principal, new Date(), transaction),
      false,
      principal.businessId,
      false,
    );
  }

  checkIn(principal: AuthPrincipal) {
    return this.core.run(
      principal,
      async (transaction) => {
        const now = new Date();
        const existing = await this.attendanceForDay(principal, now, transaction);

        if (existing) {
          return existing;
        }

        return transaction.staffAttendance.create({
          data: {
            businessId: principal.businessId,
            userId: principal.userId,
            workDate: new Date(workDay(now)),
            checkedInAt: now,
          },
        });
      },
      false,
    );
  }

  checkOut(principal: AuthPrincipal, id: string) {
    return this.core.run(
      principal,
      async (transaction) => {
        const attendance = await transaction.staffAttendance.findFirst({
          where: { id, businessId: principal.businessId, userId: principal.userId },
        });

        if (!attendance) {
          throw notFound('ATTENDANCE_NOT_FOUND', 'Không tìm thấy bản chấm công.');
        }

        if (attendance.checkedOutAt) {
          return attendance;
        }

        return transaction.staffAttendance.update({
          where: { id },
          data: { checkedOutAt: new Date() },
        });
      },
      false,
    );
  }

  listRequests(principal: AuthPrincipal, { page = 1, limit = 20 }: PageQueryDto, manage = false) {
    return this.core.run(
      principal,
      async (transaction) => {
        const where: Prisma.StaffScheduleRequestWhereInput = {
          businessId: principal.businessId,
          ...(manage
            ? { status: 'PENDING', branchId: principal.branchId ?? undefined }
            : { userId: principal.userId, ...this.requestLocation(principal) }),
        };
        const [rows, total] = await Promise.all([
          transaction.staffScheduleRequest.findMany({
            where,
            orderBy: [{ createdAt: manage ? 'asc' : 'desc' }, { id: 'asc' }],
            include: { user: { select: { fullName: true } }, branch: { select: { name: true } } },
            skip: (page - 1) * limit,
            take: limit,
          }),
          transaction.staffScheduleRequest.count({ where }),
        ]);

        return paginate(rows, total, page, limit);
      },
      false,
      principal.businessId,
      false,
    );
  }

  private requestLocation(principal: AuthPrincipal): Prisma.StaffScheduleRequestWhereInput {
    const work = principal.workLocation;

    if (!work) {
      return {};
    }

    return { branchId: work.kind === 'branches' ? work.id : { in: [] } };
  }

  saveRequest(principal: AuthPrincipal, body: StaffScheduleRequestDto, id?: string) {
    return this.core.run(
      principal,
      async (transaction) => {
        const branchId = principal.branchId;

        if (!branchId) {
          throw conflict(
            'STAFF_BRANCH_REQUIRED',
            'Cần được phân vào chi nhánh trước khi đăng ký ca.',
          );
        }

        if (body.workDate < workDay(new Date()) || body.startTime >= body.endTime) {
          invalid('Chọn ngày từ hôm nay và giờ kết thúc sau giờ bắt đầu.');
        }

        await this.core.reference('Branch', branchId, principal, transaction);

        if (id) {
          await this.pendingRequest(principal, id, transaction, false);
        }

        const startsAt = new Date(`${body.workDate}T${body.startTime}:00+07:00`);
        const endsAt = new Date(`${body.workDate}T${body.endTime}:00+07:00`);
        const overlap = await transaction.staffScheduleRequest.findFirst({
          where: {
            businessId: principal.businessId,
            userId: principal.userId,
            status: 'PENDING',
            startsAt: { lt: endsAt },
            endsAt: { gt: startsAt },
            ...(id ? { id: { not: id } } : {}),
          },
        });

        if (overlap) {
          throw conflict('STAFF_REQUEST_OVERLAP', 'Bạn đã có yêu cầu chờ duyệt trùng khung giờ.');
        }

        const data = {
          branchId,
          workDate: new Date(body.workDate),
          startsAt,
          endsAt,
          note: body.note?.trim() || null,
        };

        return id
          ? transaction.staffScheduleRequest.update({ where: { id }, data })
          : transaction.staffScheduleRequest.create({
              data: { ...data, businessId: principal.businessId, userId: principal.userId },
            });
      },
      false,
    );
  }

  withdrawRequest(principal: AuthPrincipal, id: string) {
    return this.core.run(
      principal,
      async (transaction) => {
        await this.pendingRequest(principal, id, transaction, false);

        return transaction.staffScheduleRequest.update({
          where: { id },
          data: { status: 'WITHDRAWN' },
        });
      },
      false,
    );
  }

  reviewRequest(principal: AuthPrincipal, id: string, status: 'APPROVED' | 'REJECTED') {
    return this.core.run(principal, async (transaction) => {
      const request = await this.pendingRequest(principal, id, transaction, true);

      if (status === 'APPROVED') {
        const employee = await transaction.user.findFirst({
          where: {
            id: request.userId,
            businessId: principal.businessId,
            branchId: request.branchId,
            status: 'ACTIVE',
          },
        });

        if (!employee) {
          throw conflict(
            'STAFF_BRANCH_CHANGED',
            'Nhân viên không còn hoạt động tại chi nhánh của ca.',
          );
        }

        await this.catalog.create(
          'EmployeeSchedule',
          {
            userId: request.userId,
            branchId: request.branchId,
            workDate: request.workDate.toISOString().slice(0, 10),
            startsAt: request.startsAt.toISOString(),
            endsAt: request.endsAt.toISOString(),
            note: request.note,
          },
          principal,
          transaction,
        );
      }

      return transaction.staffScheduleRequest.update({
        where: { id },
        data: { status, reviewedAt: new Date(), reviewedById: principal.userId },
      });
    });
  }

  private async pendingRequest(
    principal: AuthPrincipal,
    id: string,
    transaction: Prisma.TransactionClient,
    manage: boolean,
  ) {
    const request = await transaction.staffScheduleRequest.findFirst({
      where: {
        id,
        businessId: principal.businessId,
        ...(manage
          ? { branchId: principal.branchId ?? undefined }
          : { userId: principal.userId, ...this.requestLocation(principal) }),
      },
    });

    if (!request) {
      throw notFound('STAFF_REQUEST_NOT_FOUND', 'Không tìm thấy yêu cầu đăng ký ca.');
    }

    if (request.status !== 'PENDING') {
      throw conflict('STAFF_REQUEST_NOT_PENDING', 'Yêu cầu này đã được xử lý.');
    }

    return request;
  }
}
