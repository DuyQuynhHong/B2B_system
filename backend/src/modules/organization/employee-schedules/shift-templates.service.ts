import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { conflict, forbidden, notFound } from '../../../common/http-errors.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { invalid } from '../../retail/retail.validation.js';
import type { SaveShiftTemplateDto, ShiftTemplateScopeDto } from './workforce.dto.js';
import {
  canReadCompany,
  locationFields,
  managerLocation,
  requireLocation,
} from './workforce-scope.js';
import { sameDayWorkWindowError } from './workforce-time.js';

const templateFields = {
  id: true,
  name: true,
  startTime: true,
  endTime: true,
} satisfies Prisma.ShiftTemplateSelect;

const companyFields = { branchId: null, warehouseId: null };

@Injectable()
export class ShiftTemplatesService {
  constructor(private readonly core: RetailCore) {}

  list(principal: AuthPrincipal, selection: ShiftTemplateScopeDto) {
    const location = this.resolveLocation(principal, selection);
    const businessId = principal.businessId;

    return this.core.run(
      principal,
      async (tx) => {
        if (location) {
          await requireLocation(tx, businessId, location);
        }

        return tx.shiftTemplate.findMany({
          where: { businessId, ...(location ? locationFields(location) : companyFields) },
          select: templateFields,
          orderBy: [{ startTime: 'asc' }, { name: 'asc' }, { id: 'asc' }],
        });
      },
      false,
      businessId,
      false,
    );
  }

  save(principal: AuthPrincipal, body: SaveShiftTemplateDto, id?: string) {
    const location = this.resolveLocation(principal, body, true);
    const scope = {
      businessId: principal.businessId,
      ...(location ? locationFields(location) : companyFields),
    };
    const { startTime, endTime } = body;
    const name = body.name.trim();

    if (!name) {
      invalid('Nhập tên ca mẫu.');
    }

    const timeError = sameDayWorkWindowError(startTime, endTime);

    if (timeError) {
      invalid(timeError);
    }

    return this.core.run(
      principal,
      async (tx) => {
        if (location) {
          await requireLocation(tx, scope.businessId, location);
        }

        if (id && !(await tx.shiftTemplate.count({ where: { ...scope, id } }))) {
          throw notFound('SHIFT_TEMPLATE_NOT_FOUND', 'Không tìm thấy ca mẫu trong phạm vi này.');
        }

        const duplicate = await tx.shiftTemplate.findFirst({
          where: {
            ...scope,
            name: { equals: name, mode: 'insensitive' },
            ...(id ? { id: { not: id } } : {}),
          },
          select: { id: true },
        });

        if (duplicate) {
          throw conflict('SHIFT_TEMPLATE_EXISTS', 'Tên ca mẫu đã có trong phạm vi này.');
        }

        const data = { name, startTime, endTime };

        return id
          ? tx.shiftTemplate.update({ where: { id, ...scope }, data, select: templateFields })
          : tx.shiftTemplate.create({ data: { ...scope, ...data }, select: templateFields });
      },
      false,
    );
  }

  remove(principal: AuthPrincipal, selection: ShiftTemplateScopeDto, id: string) {
    const location = this.resolveLocation(principal, selection, true);
    const scope = {
      businessId: principal.businessId,
      ...(location ? locationFields(location) : companyFields),
    };

    return this.core.run(
      principal,
      async (tx) => {
        const deleted = await tx.shiftTemplate.deleteMany({ where: { ...scope, id } });

        if (!deleted.count) {
          throw notFound('SHIFT_TEMPLATE_NOT_FOUND', 'Không tìm thấy ca mẫu trong phạm vi này.');
        }

        return { deleted: true };
      },
      false,
    );
  }

  private resolveLocation(
    principal: AuthPrincipal,
    selection: ShiftTemplateScopeDto,
    write = false,
  ) {
    if (
      write &&
      !principal.managedLocation &&
      !principal.permissions.includes('employee-schedules.write')
    ) {
      throw forbidden('SHIFT_TEMPLATE_FORBIDDEN', 'Bạn không có quyền quản lý ca mẫu.');
    }

    const { kind, locationId } = selection;

    if (kind === 'company') {
      if (locationId !== undefined) {
        invalid('Phạm vi toàn chuỗi không nhận mã chi nhánh hoặc kho.');
      }

      if (!canReadCompany(principal)) {
        throw forbidden(
          'SHIFT_TEMPLATE_FORBIDDEN',
          'Bạn không có quyền truy cập ca mẫu toàn chuỗi.',
        );
      }

      return null;
    }

    if (!locationId) {
      invalid('Thiếu mã chi nhánh hoặc kho của ca mẫu.');
    }

    return managerLocation(
      principal,
      { kind, locationId },
      write && Boolean(principal.managedLocation),
    );
  }
}
