import { Injectable } from '@nestjs/common';
import { forbidden, serviceUnavailable } from '../../../common/http-errors.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal } from '../../retail/retail.types.js';
import { invalid, validate } from '../../retail/retail.validation.js';
import * as Dto from './holidays.dto.js';
import * as Queries from './holidays.query.dto.js';
import { GoogleHolidayCalendar } from './google-holiday-calendar.service.js';

@Injectable()
export class HolidaysService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
    private readonly calendar: GoogleHolidayCalendar,
  ) {}

  listHolidays(principal: Principal, query: Queries.HolidayQueryDto) {
    this.requireBusinessManager(principal);
    const { isActive, from, to, ...filters } = query;

    return this.transactions.run(
      principal,
      { query: filters },
      { write: false },
      async (context, transaction) => {
        const resource = RESOURCES['Holiday']!;
        const model = resource.model;
        const statusFilter = isActive === undefined ? {} : { isActive: isActive === 'true' };
        const holidayDate = this.core.range({
          from: from?.length === 10 ? `${from}T00:00:00Z` : from,
          to: to?.length === 10 ? `${to}T23:59:59.999Z` : to,
        });

        return this.core.list(
          model,
          context.principal,
          context.query,
          { ...statusFilter, holidayDate },
          transaction,
        );
      },
    );
  }

  createHoliday(principal: Principal, body: Dto.CreateHolidayDto) {
    this.requireBusinessManager(principal);

    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        audit: { action: 'holidays.createHoliday', resource: 'Holiday', model: 'Holiday' },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        return this.catalogRules.create('Holiday', body, principal, transaction);
      },
    );
  }

  getHoliday(principal: Principal, id: string) {
    this.requireBusinessManager(principal);

    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Holiday']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id, principal, transaction);

        return this.core.safe(row);
      },
    );
  }

  updateHoliday(principal: Principal, id: string, body: Dto.UpdateHolidayDto) {
    this.requireBusinessManager(principal);

    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: { action: 'holidays.updateHoliday', resource: 'Holiday', model: 'Holiday' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['Holiday']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id!, principal, transaction);
        const data = validate(
          model,
          body,
          resource.fields.filter(
            (field) => !['roleId', 'branchId'].includes(field) || model !== 'User',
          ),
        );

        if (!Object.keys(data).length) {
          invalid('Provide at least one editable field');
        }

        await this.core.references(model, data, principal, transaction);
        await this.catalogRules.validateCombined(
          model,
          { ...row, ...data },
          principal,
          transaction,
        );

        return this.core.safe(
          await this.core.model(model, transaction).update({ where: { id }, data }),
        );
      },
    );
  }

  deleteHoliday(principal: Principal, id: string, body: Dto.DeleteHolidayDto) {
    this.requireBusinessManager(principal);

    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: { action: 'holidays.deleteHoliday', resource: 'Holiday', model: 'Holiday' },
      },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['Holiday']!;
        const model = resource.model;
        const id = params.id!;

        await this.core.get(model, id!, principal, transaction);
        await this.core
          .model(model, transaction)
          .deleteMany({ where: { id, businessId: principal.businessId } });

        return { deleted: true };
      },
    );
  }

  async syncVietnamHolidays(principal: Principal) {
    this.requireBusinessManager(principal);

    const year = Number(
      new Intl.DateTimeFormat('en', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
      }).format(new Date()),
    );
    const rows = await this.calendar.listVietnamHolidays(year);

    if (!rows.length) {
      throw serviceUnavailable(
        'GOOGLE_CALENDAR_EMPTY',
        'Google Calendar không trả về ngày lễ của năm hiện tại. Vui lòng thử lại.',
      );
    }

    return this.transactions.run(
      principal,
      {},
      {
        write: true,
        audit: { action: 'holidays.syncVietnamHolidays', resource: 'Holiday', model: 'Holiday' },
      },
      async ({ principal }, tx) => {
        await tx.holiday.deleteMany({
          where: {
            businessId: principal.businessId,
            source: 'GOOGLE_CALENDAR',
            holidayDate: {
              gte: new Date(Date.UTC(year, 0, 1)),
              lt: new Date(Date.UTC(year + 1, 0, 1)),
            },
          },
        });

        const result = await tx.holiday.createMany({
          data: rows.map((row) => ({
            ...row,
            businessId: principal.businessId,
            source: 'GOOGLE_CALENDAR',
          })),
          skipDuplicates: true,
        });

        return { year, added: result.count };
      },
    );
  }

  private requireBusinessManager(principal: Principal) {
    if (
      principal.isBusinessManager !== true ||
      principal.managedLocation ||
      principal.workLocation
    ) {
      throw forbidden('HOLIDAYS_MANAGER_REQUIRED', 'Chỉ quản lý tổng được quản lý ngày lễ.');
    }
  }
}
