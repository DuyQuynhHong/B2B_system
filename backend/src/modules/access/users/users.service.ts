import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { LOCATION_MANAGER_ROLES } from '../../../common/authorization/permissions.js';
import { conflict, forbidden } from '../../../common/http-errors.js';
import { PaginatedResult } from '../../../common/paginated-result.js';
import { PasswordService } from '../../identity/password.service.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Input, Principal, Row, Transaction } from '../../retail/retail.types.js';
import { allow, invalid, text, validate } from '../../retail/retail.validation.js';
import * as Dto from './users.dto.js';
import * as Queries from './users.query.dto.js';

const managerEmployeeSelect = {
  id: true,
  fullName: true,
  phone: true,
  username: true,
  status: true,
  roles: { select: { id: true, code: true, name: true } },
  roleBeforeManagement: { select: { id: true, code: true, name: true } },
} satisfies Prisma.UserSelect;

function managerEmployee({
  roles: role,
  roleBeforeManagement: previousRole,
  ...employee
}: Prisma.UserGetPayload<{ select: typeof managerEmployeeSelect }>) {
  return { ...employee, role, previousRole };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
    private readonly passwords: PasswordService,
  ) {}

  private async managerLocation(
    principal: Principal,
    kind: string,
    id: string,
    transaction: Transaction,
  ) {
    if (kind !== 'branches' && kind !== 'warehouses') {
      invalid('Địa điểm phải là chi nhánh hoặc kho.');
    }

    if (
      principal.branchId ||
      principal.managedLocation ||
      principal.workLocation ||
      !principal.permissions.includes(`${kind}.write`)
    ) {
      throw forbidden('LOCATION_SCOPE', 'Chỉ tài khoản toàn chuỗi được đổi quản lý địa điểm.');
    }

    const model = kind === 'branches' ? 'Branch' : 'Warehouse';
    const location = await this.core.reference(model, id, principal, transaction);

    if (model === 'Warehouse' && location.branchId) {
      invalid('Hãy chọn kho hàng độc lập.');
    }

    return {
      roleCode: LOCATION_MANAGER_ROLES[kind],
      ...(kind === 'branches'
        ? { managerField: 'managedBranchId' as const, staffField: 'branchId' as const }
        : { managerField: 'managedWarehouseId' as const, staffField: 'warehouseId' as const }),
    };
  }

  private eligibleManagers(
    principal: Principal,
    staffField: 'branchId' | 'warehouseId',
    id: string,
  ): Prisma.UserWhereInput {
    const assignedElsewhere =
      staffField === 'branchId'
        ? { roles: { isSystem: true, code: 'WAREHOUSE' }, warehouses: { is: { branchId: null } } }
        : { roles: { isSystem: true, code: 'SALES' } };

    return {
      businessId: principal.businessId,
      [staffField]: id,
      id: { not: principal.userId },
      status: 'ACTIVE',
      roles: {
        code: { notIn: ['MANAGER', ...Object.values(LOCATION_MANAGER_ROLES)] },
        status: 'ACTIVE',
      },
      managedBranchId: null,
      managedWarehouseId: null,
      NOT: assignedElsewhere,
    };
  }

  getLocationManager(
    principal: Principal,
    kind: string,
    id: string,
    { keyword }: Queries.LocationManagerQueryDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (_, transaction) => {
        const { managerField, staffField } = await this.managerLocation(
          principal,
          kind,
          id,
          transaction,
        );
        const eligible = this.eligibleManagers(principal, staffField, id);
        const term = keyword?.trim();
        const match = { contains: term, mode: 'insensitive' as const };
        const [current, candidates, eligibleCount] = await Promise.all([
          transaction.user.findFirst({
            where: { businessId: principal.businessId, [managerField]: id },
            select: managerEmployeeSelect,
          }),
          transaction.user.findMany({
            where: {
              ...eligible,
              ...(term
                ? {
                    OR: [
                      { fullName: match },
                      { phone: match },
                      { username: match },
                      { email: match },
                    ],
                  }
                : {}),
            },
            select: managerEmployeeSelect,
            orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
            take: 30,
          }),
          transaction.user.count({ where: eligible }),
        ]);

        return {
          current: current ? managerEmployee(current) : null,
          candidates: candidates.map(managerEmployee),
          eligibleCount,
        };
      },
    );
  }

  assignLocationManager(
    principal: Principal,
    kind: string,
    id: string,
    { userId }: Dto.AssignLocationManagerDto,
  ) {
    return this.transactions.run(
      principal,
      { params: { id }, body: { userId } },
      {
        write: true,
        audit: { action: 'users.assignLocationManager', resource: 'LocationManager' },
      },
      async (_, transaction) => {
        const { managerField, staffField, roleCode } = await this.managerLocation(
          principal,
          kind,
          id,
          transaction,
        );
        const current = await transaction.user.findFirst({
          where: { businessId: principal.businessId, [managerField]: id },
          select: managerEmployeeSelect,
        });

        if (current?.id === userId) {
          return { id, previousUserId: userId, previous: null, current: managerEmployee(current) };
        }

        const user = await transaction.user.findFirst({
          where: { AND: [this.eligibleManagers(principal, staffField, id), { id: userId }] },
          select: { id: true, roleId: true },
        });

        if (!user) {
          throw conflict(
            'INVALID_LOCATION_MANAGER',
            'Hãy chọn nhân viên đang làm việc tại địa điểm này và chưa quản lý địa điểm khác.',
          );
        }

        const role = await transaction.role.findFirst({
          where: {
            businessId: principal.businessId,
            code: roleCode,
            isSystem: true,
            status: 'ACTIVE',
          },
          include: { rolePermissions: { include: { permissions: true } } },
        });

        if (!role) {
          throw conflict(
            'LOCATION_MANAGER_ROLE_MISSING',
            'Chưa có vai trò quản lý cho địa điểm này.',
          );
        }

        if (
          role.rolePermissions.some(
            ({ permissions }) => !principal.permissions.includes(permissions.code),
          )
        ) {
          throw forbidden(
            'ROLE_ESCALATION',
            'Tài khoản của bạn không đủ quyền để bàn giao vai trò này.',
          );
        }

        let previous = null;

        if (current) {
          if (!current.roleBeforeManagement || current.roles.id !== role.id) {
            throw conflict(
              'INVALID_LOCATION_MANAGER_ROLE',
              'Thông tin vai trò của quản lý hiện tại không hợp lệ.',
            );
          }

          const restored = await transaction.user.update({
            where: { id: current.id },
            data: {
              [managerField]: null,
              roleId: current.roleBeforeManagement.id,
              roleBeforeManagementId: null,
              updatedAt: new Date(),
            },
            select: managerEmployeeSelect,
          });

          await this.catalogRules.revoke(current.id, principal, transaction);
          previous = managerEmployee(restored);
        }

        const next = await transaction.user.update({
          where: { id: user.id },
          data: {
            [managerField]: id,
            roleId: role.id,
            roleBeforeManagementId: user.roleId,
            updatedAt: new Date(),
          },
          select: managerEmployeeSelect,
        });

        await this.catalogRules.revoke(next.id, principal, transaction);

        return {
          id,
          previousUserId: current?.id ?? null,
          previous,
          current: managerEmployee(next),
        };
      },
    );
  }

  listUsers(principal: Principal, query: Queries.UserQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['User']!;
        const model = resource.model;

        const result = await this.core.list(model, principal, query, {}, transaction);

        if (Array.isArray(result)) {
          return result.map((user) => this.presentUser(user));
        }

        return new PaginatedResult(
          result.data.map((user: Row) => this.presentUser(user)),
          result.meta,
        );
      },
    );
  }

  createUser(principal: Principal, body: Dto.CreateUserDto) {
    return this.transactions.run(
      principal,
      { body },
      { write: true, audit: { action: 'users.createUser', resource: 'User', model: 'User' } },
      async (context, transaction) => {
        const { principal, body } = context;

        return this.presentUser(
          await this.catalogRules.create(
            'User',
            this.normalizeUser(body, false),
            principal,
            transaction,
          ),
        );
      },
    );
  }

  resetUserPassword(principal: Principal, id: string, body: Dto.ResetUserPasswordDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        audit: { action: 'users.resetUserPassword', resource: 'User', model: 'User' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const user = await this.core.get('User', id!, principal, transaction);

        await this.catalogRules.manageUser(user, principal, transaction);
        allow(body, ['newPassword']);
        const password = this.catalogRules.password(body.newPassword);

        await transaction.user.update({
          where: { id },
          data: { passwordHash: await this.passwords.hash(password) },
        });
        await this.catalogRules.revoke(id!, principal, transaction);

        return { passwordChanged: true };
      },
    );
  }

  updateUserStatus(principal: Principal, id: string, body: Dto.UpdateUserStatusDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      { write: true, audit: { action: 'users.updateUserStatus', resource: 'User', model: 'User' } },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['User']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id!, principal, transaction);
        const data = validate(model, body, ['status'], ['status']);

        await this.catalogRules.manageUser(row, principal, transaction);

        if (data.status === 'INACTIVE') {
          await this.catalogRules.protectLastManager(row, principal, transaction);
        }

        await this.catalogRules.revoke(id!, principal, transaction);

        return this.core.safe(
          await this.core.model(model, transaction).update({ where: { id }, data }),
        );
      },
    );
  }

  moveUserToBranch(principal: Principal, id: string, body: Dto.MoveUserToBranchDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      { write: true, audit: { action: 'users.moveUserToBranch', resource: 'User', model: 'User' } },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const user = await this.core.get('User', id!, principal, transaction);

        await this.catalogRules.manageUser(user, principal, transaction);
        const field = 'branchId';
        const data = validate('User', body, [field], [field]);

        await this.catalogRules.validateCombined(
          'User',
          { ...user, ...data },
          principal,
          transaction,
        );

        await this.core.references('User', data, principal, transaction);

        if (principal.branchId && data.branchId !== principal.branchId) {
          throw forbidden('BRANCH_SCOPE', 'Cannot move a user outside your branch');
        }

        const updated = await this.core.model('User', transaction).update({ where: { id }, data });

        await this.catalogRules.revoke(id!, principal, transaction);

        return this.core.safe(updated);
      },
    );
  }

  changeUserRole(principal: Principal, id: string, body: Dto.ChangeUserRoleDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      { write: true, audit: { action: 'users.changeUserRole', resource: 'User', model: 'User' } },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const user = await this.core.get('User', id!, principal, transaction);

        await this.catalogRules.manageUser(user, principal, transaction);
        const data = validate('User', body, ['roleId', 'branchId'], ['roleId']);

        await this.catalogRules.grantRole(text(data, 'roleId'), principal, transaction);
        const nextRole = await this.core.get('Role', text(data, 'roleId'), principal, transaction);

        if (nextRole.code === 'MANAGER') {
          data.branchId = null;
        }

        await this.catalogRules.validateCombined(
          'User',
          { ...user, ...data },
          principal,
          transaction,
        );
        await this.core.references('User', data, principal, transaction);

        if (data.roleId !== user.roleId) {
          await this.catalogRules.protectLastManager(user, principal, transaction);
        }

        const updated = await this.core.model('User', transaction).update({ where: { id }, data });

        await this.catalogRules.revoke(id!, principal, transaction);

        return this.core.safe(updated);
      },
    );
  }

  getUser(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (context, transaction) => {
        const { principal, params } = context;
        const resource = RESOURCES['User']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id, principal, transaction);

        return this.presentUser(this.core.safe(row));
      },
    );
  }

  updateUser(principal: Principal, id: string, body: Dto.UpdateUserDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      { write: true, audit: { action: 'users.updateUser', resource: 'User', model: 'User' } },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const resource = RESOURCES['User']!;
        const model = resource.model;
        const id = params.id!;
        const row = await this.core.get(model, id!, principal, transaction);

        await this.catalogRules.manageUser(row, principal, transaction);
        const data = validate(
          model,
          this.normalizeUser(body, true),
          resource.fields.filter((field) => !['roleId', 'branchId'].includes(field)),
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

        if (data.warehouseId !== undefined && row.warehouseId !== data.warehouseId) {
          await this.catalogRules.revoke(id, principal, transaction);
        }

        return this.presentUser(
          this.core.safe(await this.core.model(model, transaction).update({ where: { id }, data })),
        );
      },
    );
  }

  private normalizeUser(body: Dto.CreateUserDto | Dto.UpdateUserDto, partial: boolean): Input {
    const profile = body.profile;
    const firstName = body.firstName ?? profile?.firstName;
    const lastName = body.lastName ?? profile?.lastName;

    if (
      (body.firstName && profile?.firstName && body.firstName !== profile.firstName) ||
      (body.lastName && profile?.lastName && body.lastName !== profile.lastName)
    ) {
      invalid('Top-level name and profile name must match');
    }

    const data: Input = {
      ...(body.username !== undefined ? { username: body.username } : {}),
      ...('password' in body && body.password !== undefined ? { password: body.password } : {}),
      ...(body.email !== undefined ? { email: body.email } : {}),
      ...('roleId' in body && body.roleId !== undefined ? { roleId: body.roleId } : {}),
      ...('branchId' in body && body.branchId !== undefined ? { branchId: body.branchId } : {}),
      ...(body.warehouseId !== undefined ? { warehouseId: body.warehouseId } : {}),
      ...(body.phoneNumber !== undefined ? { phone: body.phoneNumber } : {}),
      ...(firstName !== undefined ? { firstName } : {}),
      ...(lastName !== undefined ? { lastName } : {}),
      ...(body.hireDate !== undefined ? { hireDate: body.hireDate } : {}),
      ...(profile?.dob !== undefined ? { dob: profile.dob } : {}),
      ...(profile?.address !== undefined ? { address: profile.address } : {}),
      ...(profile?.gender !== undefined ? { gender: profile.gender } : {}),
    };

    if (firstName !== undefined || lastName !== undefined) {
      if (partial && (firstName === undefined || lastName === undefined)) {
        invalid('firstName and lastName must be updated together');
      }

      data.fullName = `${String(lastName).trim()} ${String(firstName).trim()}`.trim();
    }

    return data;
  }

  private presentUser(row: Row): Row {
    return {
      ...row,
      phoneNumber: row.phone ?? null,
      profile: {
        firstName: row.firstName ?? null,
        lastName: row.lastName ?? null,
        dob: row.dob ?? null,
        address: row.address ?? null,
        gender: row.gender ?? null,
      },
    };
  }
}
