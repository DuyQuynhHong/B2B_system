import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { Prisma } from '../../../generated/prisma/client.js';
import { BRANCH_ROLES } from '../../common/authorization/permissions.js';
import { unauthorized } from '../../common/http-errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { AuthPrincipal } from './auth.types.js';
import { ACCESS_TOKEN_SECONDS, REFRESH_TOKEN_SECONDS } from './auth.types.js';

export const tokenHash = (value: string) => createHash('sha256').update(value).digest('hex');

export const randomToken = () => randomBytes(32).toString('base64url');

export const sessionUserInclude = {
  businesses: true,
  roles: { include: { rolePermissions: { include: { permissions: true } } } },
} satisfies Prisma.UserInclude;

export type SessionUser = Prisma.UserGetPayload<{ include: typeof sessionUserInclude }>;

export function assertActiveUser(user: SessionUser) {
  if (
    user.status !== 'ACTIVE' ||
    user.businesses.status !== 'ACTIVE' ||
    user.roles.status !== 'ACTIVE' ||
    (user.roles.isSystem && BRANCH_ROLES.includes(user.roles.code) && !user.branchId)
  ) {
    throw unauthorized('ACCOUNT_UNAVAILABLE', 'Account is unavailable');
  }
}

export function safeUser(user: SessionUser) {
  return {
    id: user.id,
    businessId: user.businessId,
    branchId: user.branchId,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    firstName: user.firstName,
    lastName: user.lastName,
    gender: user.gender,
    dob: user.dob,
    address: user.address,
    role: { id: user.roles.id, code: user.roles.code, name: user.roles.name },
    permissions: user.roles.rolePermissions.map((entry) => entry.permissions.code).sort(),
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
      branchId: session.user.branchId,
      warehouseId: session.user.warehouseId,
      permissions: session.user.roles.rolePermissions.map((entry) => entry.permissions.code),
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
