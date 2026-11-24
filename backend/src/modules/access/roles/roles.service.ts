import { Injectable } from '@nestjs/common';
import { conflict, forbidden } from '../../../common/http-errors.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal } from '../../retail/retail.types.js';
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

  listRoles(principal: Principal, query: Queries.RoleQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES.Role!;
        const model = resource.model;

        return this.core.list(model, principal, query, {}, transaction);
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
        const role = await this.core.get('Role', id!, principal, transaction);

        this.catalogRules.mutableRole(role);
        allow(body, ['permissionIds', 'permissionCodes']);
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
            : { code: { in: values as string[] } },
        });

        if (
          permissions.length !== new Set(values).size ||
          permissions.some(
            (permission) =>
              permission.code.startsWith('platform.') ||
              !principal.permissions.includes(permission.code),
          )
        ) {
          throw forbidden('PERMISSION_ESCALATION', 'You cannot grant permissions you do not have');
        }

        await transaction.rolePermission.deleteMany({
          where: { businessId: principal.businessId, roleId: id },
        });
        await transaction.rolePermission.createMany({
          data: permissions.map((permission) => ({
            businessId: principal.businessId,
            roleId: id!,
            permissionId: permission.id,
          })),
        });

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

        this.catalogRules.mutableRole(row);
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

  deleteRole(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: true, audit: { action: 'roles.deleteRole', resource: 'Role', model: 'Role' } },
      async (context, transaction) => {
        const { principal, params } = context;
        const roleId = params.id!;
        const role = await this.core.get('Role', roleId, principal, transaction);

        this.catalogRules.mutableRole(role);

        const users = await transaction.user.count({
          where: { businessId: principal.businessId, roleId },
        });

        if (users > 0) {
          throw conflict(
            'ROLE_IN_USE',
            'Assign another role to employees before deleting this role',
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
}
