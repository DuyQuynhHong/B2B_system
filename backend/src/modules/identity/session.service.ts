import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  managementPermissions,
  staffPermissions,
} from '../../common/authorization/location-management.js';
import {
  BRANCH_ROLES,
  isLocationManagerRole,
  LOCATION_MANAGER_ROLES,
} from '../../common/authorization/permissions.js';
import { unauthorized } from '../../common/http-errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { AuthPrincipal, ManagedLocation } from './auth.types.js';
import { ACCESS_TOKEN_SECONDS, REFRESH_TOKEN_SECONDS } from './auth.types.js';

export const tokenHash = (value: string) => createHash('sha256').update(value).digest('hex');

export const randomToken = () => randomBytes(32).toString('base64url');

export const sessionUserInclude = {
  businesses: true,
  branches: { select: { id: true, name: true, status: true } },
  warehouses: { select: { id: true, name: true, status: true, branchId: true } },
  managedBranch: { select: { id: true, name: true, status: true } },
  managedWarehouse: { select: { id: true, name: true, status: true, branchId: true } },
  roles: { include: { rolePermissions: { include: { permissions: true } } } },
} satisfies Prisma.UserInclude;

export type SessionUser = Prisma.UserGetPayload<{ include: typeof sessionUserInclude }>;

function staffAssignment(user: SessionUser) {
  const role = user.roles.isSystem ? user.roles.code : undefined;

  if (
    (role === 'WAREHOUSE' || (!user.roles.isSystem && !user.branchId)) &&
    user.warehouses?.branchId === null
  ) {
    return { kind: 'warehouses', record: user.warehouses, role: 'WAREHOUSE' } as const;
  }

  if (role === 'SALES' || role === 'WAREHOUSE') {
    return { kind: 'branches', record: user.branches, role } as const;
  }

  return undefined;
}

export function assertActiveUser(user: SessionUser) {
  const staff = staffAssignment(user);
  const expectedManagerRole = user.managedBranch
    ? LOCATION_MANAGER_ROLES.branches
    : user.managedWarehouse
      ? LOCATION_MANAGER_ROLES.warehouses
      : null;

  if (
    user.status !== 'ACTIVE' ||
    user.businesses.status !== 'ACTIVE' ||
    user.roles.status !== 'ACTIVE' ||
    (expectedManagerRole &&
      (!user.roles.isSystem ||
        user.roles.code !== expectedManagerRole ||
        !user.roleBeforeManagementId)) ||
    (!expectedManagerRole && isLocationManagerRole(user.roles.code)) ||
    (user.managedBranch && user.managedBranch.status !== 'ACTIVE') ||
    (user.managedWarehouse &&
      (user.managedWarehouse.status !== 'ACTIVE' || user.managedWarehouse.branchId !== null)) ||
    (!user.managedBranch && !user.managedWarehouse && staff && staff.record?.status !== 'ACTIVE') ||
    (!staff && user.roles.isSystem && BRANCH_ROLES.includes(user.roles.code) && !user.branchId)
  ) {
    throw unauthorized('ACCOUNT_UNAVAILABLE', 'Account is unavailable');
  }
}

function userScope(user: SessionUser) {
  let managedLocation: ManagedLocation | undefined;

  if (user.managedBranch) {
    managedLocation = {
      kind: 'branches',
      id: user.managedBranch.id,
      name: user.managedBranch.name,
    };
  } else if (user.managedWarehouse) {
    managedLocation = {
      kind: 'warehouses',
      id: user.managedWarehouse.id,
      name: user.managedWarehouse.name,
    };
  }

  const staff = managedLocation ? undefined : staffAssignment(user);
  const workLocation = staff?.record && {
    kind: staff.kind,
    id: staff.record.id,
    name: staff.record.name,
  };
  const location = managedLocation ?? workLocation;
  const permissions = user.roles.rolePermissions.map((entry) => entry.permissions.code).sort();
  const allowedManagerPermissions = managedLocation && managementPermissions(managedLocation.kind);

  return {
    branchId: location ? (location.kind === 'branches' ? location.id : null) : user.branchId,
    warehouseId: location
      ? location.kind === 'warehouses'
        ? location.id
        : null
      : user.warehouseId,
    managedLocation,
    workLocation: workLocation ?? undefined,
    permissions: allowedManagerPermissions
      ? permissions.filter((permission) => allowedManagerPermissions.includes(permission))
      : staff
        ? staffPermissions(staff.role, permissions)
        : permissions,
  };
}

export function safeUser(user: SessionUser) {
  const scope = userScope(user);

  return {
    id: user.id,
    businessId: user.businessId,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    firstName: user.firstName,
    lastName: user.lastName,
    gender: user.gender,
    dob: user.dob,
    address: user.address,
    role: {
      id: user.roles.id,
      code: user.roles.code,
      name: user.roles.name,
    },
    ...scope,
    business: { id: user.businessId, code: user.businesses.code, name: user.businesses.name },
  };
}

@Injectable()
export class SessionService {
  constructor(private readonly prisma: PrismaService) {}

  async issue(transaction: Prisma.TransactionClient, user: SessionUser) {
    const accessToken = randomToken();
    const refreshToken = randomToken();
    const now = Date.now();
    const refreshExpiresAt = new Date(now + REFRESH_TOKEN_SECONDS * 1000);

    await transaction.authSession.create({
      data: {
        businessId: user.businessId,
        userId: user.id,
        accessTokenHash: tokenHash(accessToken),
        refreshTokenHash: tokenHash(refreshToken),
        accessExpiresAt: new Date(now + ACCESS_TOKEN_SECONDS * 1000),
        refreshExpiresAt,
      },
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: ACCESS_TOKEN_SECONDS,
      refreshExpiresAt,
      user: safeUser(user),
    };
  }

  async authenticate(accessToken: string): Promise<AuthPrincipal> {
    const session = await this.prisma.authSession.findUnique({
      where: { accessTokenHash: tokenHash(accessToken) },
      include: { user: { include: sessionUserInclude } },
    });

    if (!session || session.revokedAt || session.accessExpiresAt <= new Date()) {
      throw unauthorized('INVALID_ACCESS_TOKEN', 'Access token is invalid or expired');
    }

    assertActiveUser(session.user);

    return {
      sessionId: session.id,
      userId: session.userId,
      businessId: session.businessId,
      isBusinessManager: session.user.roles.isSystem && session.user.roles.code === 'MANAGER',
      roleCode: session.user.roles.code,
      ...userScope(session.user),
    };
  }

  async refresh(refreshToken: string) {
    const hash = tokenHash(refreshToken);

    return this.prisma.$transaction(async (transaction) => {
      const session = await transaction.authSession.findUnique({
        where: { refreshTokenHash: hash },
        include: { user: { include: sessionUserInclude } },
      });
      const now = new Date();

      if (!session || session.revokedAt || session.refreshExpiresAt <= now) {
        throw unauthorized('INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
      }

      assertActiveUser(session.user);
      const accessToken = randomToken();
      const nextRefreshToken = randomToken();
      const accessExpiresAt = new Date(
        Math.min(now.getTime() + ACCESS_TOKEN_SECONDS * 1000, session.refreshExpiresAt.getTime()),
      );
      const claimed = await transaction.authSession.updateMany({
        where: {
          id: session.id,
          refreshTokenHash: hash,
          revokedAt: null,
          refreshExpiresAt: { gt: now },
        },
        data: {
          accessTokenHash: tokenHash(accessToken),
          refreshTokenHash: tokenHash(nextRefreshToken),
          accessExpiresAt,
        },
      });

      if (claimed.count !== 1) {
        throw unauthorized('INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
      }

      return {
        accessToken,
        refreshToken: nextRefreshToken,
        tokenType: 'Bearer',
        expiresIn: Math.floor((accessExpiresAt.getTime() - now.getTime()) / 1000),
        refreshExpiresAt: session.refreshExpiresAt,
        user: safeUser(session.user),
      };
    });
  }
}
