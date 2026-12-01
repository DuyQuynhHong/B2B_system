import { Injectable } from '@nestjs/common';
import { rolePermissionScope } from '../../../common/authorization/location-management.js';
import { isLocationManagerRole } from '../../../common/authorization/permissions.js';
import { conflict, forbidden } from '../../../common/http-errors.js';
import { PaginatedResult } from '../../../common/paginated-result.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Input, Principal, Row, Transaction } from '../../retail/retail.types.js';
import { allow, invalid, uuid, validate } from '../../retail/retail.validation.js';
import * as Dto from './roles.dto.js';
import * as Queries from './roles.query.dto.js';

@Injectable()
export class RolesService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
  ) {}

  listPermissions(principal: Principal, query: Queries.PermissionQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.list(
          'Permission',
          principal,
          query,
          { NOT: { code: { startsWith: 'platform.' } } },
          transaction,
        );
      },
    );
  }

  listRoles(principal: Principal, { includeSummary, ...query }: Queries.RoleQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const roles = await this.core.list('Role', principal, query, {}, transaction);

        if (includeSummary !== 'true' || Array.isArray(roles) || roles.data.length === 0) {
          return roles;
        }

        const roleIds = roles.data.map((role) => String(role.id));
        const grants = await transaction.rolePermission.findMany({
          where: { businessId: principal.businessId, roleId: { in: roleIds } },
          select: { roleId: true, permissions: { select: { code: true } } },
        });
        const permissionCodes = new Map(roleIds.map((id) => [id, [] as string[]]));

        for (const grant of grants) {
          permissionCodes.get(grant.roleId)?.push(grant.permissions.code);
        }

        const canReadUsers = principal.permissions.includes('users.read');
        const counts = canReadUsers
          ? await transaction.user.groupBy({
              by: ['roleId'],
              where: { ...this.core.scope('User', principal), roleId: { in: roleIds } },
              _count: { _all: true },
            })
          : [];
        const userCounts = new Map(counts.map((row) => [row.roleId, row._count._all]));

        return new PaginatedResult(
          roles.data.map((role) => ({
            ...role,
            permissionCodes: permissionCodes.get(String(role.id)) ?? [],
            permissionScope: role.isSystem ? rolePermissionScope(role.code) : undefined,
            userCount: canReadUsers ? (userCounts.get(String(role.id)) ?? 0) : null,
          })),
          roles.meta,
        );
      },
    );
  }

  createRole(principal: Principal, body: Dto.CreateRoleDto) {
    return this.transactions.run(
      principal,
      { body },
      { write: true, audit: { action: 'roles.createRole', resource: 'Role', model: 'Role' } },
      async (context, transaction) => {
        const { principal, body } = context;

        return this.catalogRules.create('Role', body, principal, transaction);
      },
    );
  }

  listRolePermissions(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;

        await this.core.get('Role', id!, principal, transaction);

        return transaction.rolePermission.findMany({
          where: { businessId: principal.businessId, roleId: id },
          include: { permissions: true },
        });
      },
    );
  }

  setRolePermissions(principal: Principal, id: string, body: Dto.SetRolePermissionsDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: { action: 'roles.setRolePermissions', resource: 'Role', model: 'Role' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const role = await this.core.get('Role', id, principal, transaction);

        this.assertEditableRole(role, principal);
        allow(body, ['permissionIds', 'permissionCodes']);
        await this.replacePermissions(id, role, body, principal, transaction);

        return transaction.rolePermission.findMany({
          where: { businessId: principal.businessId, roleId: id },
          include: { permissions: true },
        });
      },
    );
  }

  updateRoleStatus(principal: Principal, id: string, body: Dto.UpdateRoleStatusDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      { write: true, audit: { action: 'roles.updateRoleStatus', resource: 'Role', model: 'Role' } },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES.Role!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id!, principal, transaction);
        const data = validate(model, body, ['status'], ['status']);

        this.catalogRules.mutableRole(row);

        return this.core.safe(
          await this.core.model(model, transaction).update({ where: { id }, data }),
        );
      },
    );
  }

  getRole(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES.Role!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id, principal, transaction);

        return this.core.safe(row);
      },
    );
  }

  updateRole(principal: Principal, id: string, body: Dto.UpdateRoleDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      { write: true, audit: { action: 'roles.updateRole', resource: 'Role', model: 'Role' } },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES.Role!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id!, principal, transaction);

        this.assertEditableRole(row, principal);
        const { permissionCodes, ...fields } = body;
        const data = validate(
          model,
          fields,
          row.isSystem ? ['name', 'description'] : resource.fields,
        );

        if (permissionCodes !== undefined) {
          if (!principal.permissions.includes('roles.permissions')) {
            throw forbidden('PERMISSION_DENIED', 'Bạn chưa có quyền phân quyền cho vai trò.');
          }

          await this.replacePermissions(id, row, { permissionCodes }, principal, transaction);
        }

        if (!Object.keys(data).length) {
          if (permissionCodes === undefined) {
            invalid('Provide at least one editable field');
          }

          return this.core.safe(row);
        }

        if (!row.isSystem) {
          await this.core.references(model, data, principal, transaction);
          await this.catalogRules.validateCombined(
            model,
            { ...row, ...data },
            principal,
            transaction,
          );
        }

        return this.core.safe(
          await this.core.model(model, transaction).update({ where: { id }, data }),
        );
      },
    );
  }

  deleteRole(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: true, audit: { action: 'roles.deleteRole', resource: 'Role', model: 'Role' } },
      async (context, transaction) => {
        const { principal, params } = context;
        const roleId = params.id!;
        const role = await this.core.get('Role', roleId, principal, transaction);

        this.assertEditableRole(role, principal);

        const users = await transaction.user.count({
          where: {
            businessId: principal.businessId,
            OR: [{ roleId }, { roleBeforeManagementId: roleId }],
          },
        });

        if (users > 0) {
          throw conflict(
            'ROLE_IN_USE',
            'Vai trò đang được sử dụng hoặc được lưu để khôi phục sau khi đổi quản lý.',
          );
        }

        if (
          isLocationManagerRole(role.code) ||
          role.code === 'WAREHOUSE' ||
          role.code === 'SALES'
        ) {
          throw conflict(
            'ROLE_REQUIRED',
            'Vai trò này cần cho phân công nhân viên và bàn giao quản lý.',
          );
        }

        await transaction.rolePermission.deleteMany({
          where: { businessId: principal.businessId, roleId },
        });
        await transaction.role.deleteMany({
          where: { businessId: principal.businessId, id: roleId },
        });

        return this.core.safe(role);
      },
    );
  }

  private assertEditableRole(role: Row, principal: Principal) {
    if (role.code === 'MANAGER') {
      throw forbidden('SYSTEM_ROLE_IMMUTABLE', 'Vai trò quản lý toàn chuỗi được hệ thống bảo vệ.');
    }

    if (
      role.isSystem &&
      (principal.branchId || principal.managedLocation || principal.workLocation)
    ) {
      throw forbidden(
        'SYSTEM_ROLE_IMMUTABLE',
        'Chỉ tài khoản toàn chuỗi được quản lý vai trò hệ thống.',
      );
    }
  }

  private async replacePermissions(
    roleId: string,
    role: Row,
    body: Input,
    principal: Principal,
    transaction: Transaction,
  ) {
    const values = body.permissionIds ?? body.permissionCodes;

    if (
      !Array.isArray(values) ||
      values.length > 200 ||
      !values.every((value) => typeof value === 'string')
    ) {
      invalid('permissionIds or permissionCodes must be an array of at most 200 values');
    }

    const permissions = await transaction.permission.findMany({
      where: body.permissionIds
        ? { id: { in: values.map((value) => uuid(value)) } }
        : { code: { in: values } },
    });

    if (
      permissions.length !== new Set(values).size ||
      permissions.some(({ code }) => code.startsWith('platform.'))
    ) {
      throw forbidden('PERMISSION_ESCALATION', 'Danh sách chứa quyền không thể cấp.');
    }

    const where = { businessId: principal.businessId, roleId };
    const scope = role.isSystem ? rolePermissionScope(role.code) : undefined;
    const restricted = permissions.filter(
      ({ code }) => !principal.permissions.includes(code) || (scope && !scope.includes(code)),
    );

    if (restricted.length) {
      const existing = await transaction.rolePermission.findMany({
        where,
        select: { permissionId: true },
      });
      const existingIds = new Set(existing.map(({ permissionId }) => permissionId));

      if (restricted.some(({ id }) => !existingIds.has(id))) {
        throw forbidden(
          'PERMISSION_ESCALATION',
          'Không thể cấp thêm quyền ngoài phạm vi của tài khoản hoặc vai trò.',
        );
      }
    }

    await transaction.rolePermission.deleteMany({ where });
    await transaction.rolePermission.createMany({
      data: permissions.map(({ id }) => ({ ...where, permissionId: id })),
    });
  }
}
