import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import type { BusinessRole } from '../../common/authorization/permissions.js';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_CODES,
  ROLE_NAMES,
} from '../../common/authorization/permissions.js';
import { serviceUnavailable } from '../../common/http-errors.js';

@Injectable()
export class DefaultRolesService {
  async provision(transaction: Prisma.TransactionClient, businessId: string) {
    const permissions = await transaction.permission.findMany({
      where: { code: { in: [...PERMISSION_CODES] } },
    });

    if (permissions.length !== PERMISSION_CODES.length) {
      throw serviceUnavailable(
        'PERMISSIONS_MISSING',
        'Apply permission migrations before registering',
      );
    }

    const permissionIds = new Map(
      permissions.map((permission) => [permission.code, permission.id]),
    );
    const roles = new Map<string, string>();

    for (const code of Object.keys(ROLE_NAMES) as BusinessRole[]) {
      const grants = DEFAULT_ROLE_PERMISSIONS[code];
      const role = await transaction.role.create({
        data: { businessId, code, name: ROLE_NAMES[code], isSystem: true },
      });

      await transaction.rolePermission.createMany({
        data: grants.map((permission) => ({
          businessId,
          roleId: role.id,
          permissionId: permissionIds.get(permission)!,
        })),
      });
      roles.set(code, role.id);
    }

    return { managerRoleId: roles.get('MANAGER')! };
  }
}
