import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { conflict, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import type { PageQueryDto } from '../../../common/request-validation.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { assignedLocation } from '../../identity/auth.types.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { invalid } from '../../retail/retail.validation.js';
import type { StaffAttendanceRangeDto, StaffScheduleRequestDto } from './staff-workspace.dto.js';
import { locationFields } from './workforce-scope.js';

const dayMs = 24 * 60 * 60 * 1000;

function workDay(now: Date) {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

@Injectable()
export class StaffWorkspaceService {
  constructor(
    private readonly core: RetailCore,
    private readonly catalog: CatalogRules,
  ) {}

  private async currentAttendance(
    principal: AuthPrincipal,
    now: Date,
    transaction: Prisma.TransactionClient,
  ) {
    const today = workDay(now);
    const workDate = new Date(today);
    const previousDay = new Date(workDate.getTime() - dayMs);
    const account = { businessId: principal.businessId, userId: principal.userId };
    const attendance = await transaction.staffAttendance.findFirst({
      where: {
        ...account,
        workDate: { in: [workDate, previousDay] },
      },
      orderBy: { workDate: 'desc' },
    });

    if (!attendance || attendance.workDate.getTime() === workDate.getTime()) {
      return attendance;
    }

    const endsAfter = attendance.checkedOutAt ? now : new Date(`${today}T00:00:00+07:00`);
    const overnightShift = await this.overnightShift(
      principal,
      previousDay,
      endsAfter,
      transaction,
    );

    return overnightShift ? attendance : null;
  }

  private overnightShift(
    principal: AuthPrincipal,
    previousDay: Date,
    endsAfter: Date,
    transaction: Prisma.TransactionClient,
  ) {
    const location = assignedLocation(principal);

    return transaction.employeeSchedule.findFirst({
      where: {
        businessId: principal.businessId,
        userId: principal.userId,
        ...(location ? locationFields(location) : {}),
        workDate: previousDay,
        status: { not: 'CANCELLED' },
        startsAt: { lte: endsAfter },
        endsAt: { gt: endsAfter },
      },
      select: { workDate: true },
    });
  }

  listAttendance(principal: AuthPrincipal, { from, to }: StaffAttendanceRangeDto) {
    const range = { gte: new Date(from), lte: new Date(to) };
    const duration = range.lte.getTime() - range.gte.getTime();

    if (duration < 0 || duration >= 62 * dayMs) {
      invalid('Chọn khoảng chấm công hợp lệ, tối đa 62 ngày.');
    }

    return this.core.run(
      principal,
      async (transaction) => {
        const businessId = principal.businessId;
        const records = await transaction.staffAttendance.findMany({
          where: { businessId, userId: principal.userId, workDate: range },
          orderBy: { workDate: 'asc' },
          select: { id: true, workDate: true, checkedInAt: true, checkedOutAt: true },
        });
        const holidays = await transaction.holiday.findMany({
          where: { businessId, isActive: true, holidayDate: range },
          orderBy: [{ holidayDate: 'asc' }, { name: 'asc' }],
          select: { id: true, holidayDate: true, name: true },
        });

        const leave = await transaction.staffWorkRequest.findMany({
          where: {
            businessId,
            userId: principal.userId,
            startsAt: { lt: new Date(range.lte.getTime() + 2 * dayMs) },
            endsAt: { gt: new Date(range.gte.getTime() - dayMs) },
            kind: 'LEAVE',
            status: { in: ['PENDING', 'APPROVED', 'REJECTED'] },
          },
          select: { id: true, workDate: true, startsAt: true, endsAt: true, status: true },
        });

        return { records, holidays, leave };
      },
      false,
      principal.businessId,
      false,
    );
  }

  getAttendance(principal: AuthPrincipal) {
    return this.core.run(
      principal,
      (transaction) => this.currentAttendance(principal, new Date(), transaction),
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
        const existing = await this.currentAttendance(principal, now, transaction);

        if (existing) {
          return existing;
        }

        const location = assignedLocation(principal);
        const workDate = new Date(workDay(now));
        const previousDay = new Date(workDate.getTime() - dayMs);
        const overnightShift = await this.overnightShift(principal, previousDay, now, transaction);

        return transaction.staffAttendance.create({
          data: {
            businessId: principal.businessId,
            userId: principal.userId,
            ...(location ? locationFields(location) : {}),
            workDate: overnightShift?.workDate ?? workDate,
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

        const now = new Date();
        const current = await this.currentAttendance(principal, now, transaction);

        if (current?.id !== id) {
          throw conflict(
            'ATTENDANCE_EXPIRED',
            'Đã qua ngày chấm công. Không thể ghi giờ ra cho lượt này.',
          );
        }

        return transaction.staffAttendance.update({
          where: { id },
          data: { checkedOutAt: now },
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
