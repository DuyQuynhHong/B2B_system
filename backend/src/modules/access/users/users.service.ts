import { Injectable } from '@nestjs/common';
import { forbidden } from '../../../common/http-errors.js';
import { PasswordService } from '../../identity/password.service.js';
import { CatalogRules } from '../../retail/catalog-rules.service.js';
import { RESOURCES } from '../../retail/resources.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal } from '../../retail/retail.types.js';
import { allow, invalid, text, validate } from '../../retail/retail.validation.js';
import * as Dto from './users.dto.js';
import * as Queries from './users.query.dto.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly catalogRules: CatalogRules,
    private readonly passwords: PasswordService,
  ) {}

  listUsers(principal: Principal, query: Queries.UserQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const resource = RESOURCES['User']!;
        const model = resource.model;

        return this.core.list(model, principal, query, {}, transaction);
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

        return this.catalogRules.create('User', body, principal, transaction);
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

        return this.core.safe(row);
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
          body,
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

        return this.core.safe(
          await this.core.model(model, transaction).update({ where: { id }, data }),
        );
      },
    );
  }
}
