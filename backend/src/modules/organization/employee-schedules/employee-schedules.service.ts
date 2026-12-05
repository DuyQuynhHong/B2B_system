import { Injectable } from '@nestjs/common';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal } from '../../retail/retail.types.js';
import { invalid, validate } from '../../retail/retail.validation.js';
import * as Dto from './employee-schedules.dto.js';
import * as Queries from './employee-schedules.query.dto.js';
import { validateShiftWorkDate } from './workforce-time.js';

@Injectable()
export class EmployeeSchedulesService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
  ) {}

  listEmployeeSchedules(principal: Principal, query: Queries.EmployeeScheduleQueryDto) {
    return this.listSchedules(principal, query);
  }

  listMySchedules(principal: Principal, query: Queries.MyEmployeeScheduleQueryDto) {
    return this.listSchedules(principal, query, principal.userId);
  }

  private listSchedules(
    principal: Principal,
    query: Queries.EmployeeScheduleQueryDto,
    userId?: string,
  ) {
    const { from, to, warehouseId, ...filters } = query;

    return this.transactions.run(
      principal,
      { query: filters },
      { write: false },
      async (context, transaction) => {
        const workDate = this.core.range({
          from: from?.length === 10 ? `${from}T00:00:00Z` : from,
          to: to?.length === 10 ? `${to}T23:59:59.999Z` : to,
        });

        return this.core.list(
          'EmployeeSchedule',
          context.principal,
          { ...context.query, sort: context.query.sort ?? 'workDate' },
          { ...(userId ? { userId } : {}), ...(warehouseId ? { warehouseId } : {}), workDate },
          transaction,
        );
      },
    );
  }

  createEmployeeSchedule(principal: Principal, body: Dto.CreateEmployeeScheduleDto) {
    validateShiftWorkDate(body.workDate, body.startsAt, body.endsAt);

    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        audit: {
          action: 'employee-schedules.createEmployeeSchedule',
          resource: 'EmployeeSchedule',
          model: 'EmployeeSchedule',
        },
      },
      async (context, transaction) => {
        const { principal, body } = context;

        return this.catalogRules.create('EmployeeSchedule', body, principal, transaction);
      },
    );
  }

  getEmployeeSchedule(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES.EmployeeSchedule!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id, principal, transaction);

        return this.core.safe(row);
      },
    );
  }

  updateEmployeeSchedule(principal: Principal, id: string, body: Dto.UpdateEmployeeScheduleDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: {
          action: 'employee-schedules.updateEmployeeSchedule',
          resource: 'EmployeeSchedule',
          model: 'EmployeeSchedule',
        },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES.EmployeeSchedule!;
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

        if (row.warehouseId && 'branchId' in data) {
          invalid('Ca thuộc kho phải giữ địa điểm kho.');
        }

        const schedule = { ...row, ...data };

        if (['workDate', 'startsAt', 'endsAt'].some((key) => key in data)) {
          validateShiftWorkDate(
            String(schedule.workDate),
            String(schedule.startsAt),
            String(schedule.endsAt),
          );
        }

        await this.core.references(model, data, principal, transaction);
        await this.catalogRules.validateCombined(model, schedule, principal, transaction);

        const changedAssignment = ['userId', 'branchId', 'workDate', 'startsAt', 'endsAt'].some(
          (key) => key in data && String(data[key]) !== String(row[key]),
        );

        if (row.seriesId && changedAssignment) {
          Object.assign(data, {
            seriesId: null,
            seriesStart: null,
            seriesEnd: null,
            seriesWeekdays: [],
          });
        }

        return this.core.safe(
          await this.core.model(model, transaction).update({ where: { id }, data }),
        );
      },
    );
  }

  deleteEmployeeSchedule(principal: Principal, id: string, body: Dto.DeleteEmployeeScheduleDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: {
          action: 'employee-schedules.deleteEmployeeSchedule',
          resource: 'EmployeeSchedule',
          model: 'EmployeeSchedule',
        },
      },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES.EmployeeSchedule!;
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
}
