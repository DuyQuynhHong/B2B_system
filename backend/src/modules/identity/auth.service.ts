import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  badRequest,
  conflict,
  serviceUnavailable,
  unauthorized,
} from '../../common/http-errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterBusinessDto,
  ResetPasswordDto,
} from './auth.dto.js';
import type { AuthPrincipal } from './auth.types.js';
import { BUSINESS_PERMISSIONS, RESET_TOKEN_SECONDS } from './auth.types.js';
import { PasswordResetDelivery } from './password-reset-delivery.service.js';
import { PasswordService } from './password.service.js';
import {
  assertActiveUser,
  randomToken,
  safeUser,
  SessionService,
  sessionUserInclude,
  tokenHash,
} from './session.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly delivery: PasswordResetDelivery,
  ) {}

  async register(dto: RegisterBusinessDto) {
    const passwordHash = await this.passwords.hash(dto.password);

    try {
      return await this.prisma.$transaction(
        async (transaction) => {
          const plan = await transaction.subscriptionPlan.findUnique({ where: { code: 'TRIAL' } });
          const permissions = await transaction.permission.findMany({
            where: { NOT: { code: { startsWith: 'platform.' } } },
          });

          if (
            !plan ||
            plan.status !== 'ACTIVE' ||
            !plan.price.isZero() ||
            plan.maxBranches < 1 ||
            plan.maxWarehouses < 1 ||
            plan.maxEmployees < 1 ||
            !BUSINESS_PERMISSIONS.every((code) =>
              permissions.some((permission) => permission.code === code),
            )
          ) {
            throw serviceUnavailable('REGISTRATION_UNAVAILABLE', 'Registration is not configured');
          }

          const business = await transaction.business.create({
            data: {
              code: dto.businessCode,
              name: dto.businessName,
              taxCode: dto.taxCode,
            },
          });
          const businessId = business.id;
          const role = await transaction.role.create({
            data: {
              businessId,
              code: 'OWNER',
              name: 'Owner',
              isSystem: true,
            },
          });

          await transaction.rolePermission.createMany({
            data: permissions.map((permission) => ({
              businessId,
              roleId: role.id,
              permissionId: permission.id,
            })),
          });
          const branch = await transaction.branch.create({
            data: { businessId, code: 'MAIN', name: 'Main branch' },
          });
          const warehouse = await transaction.warehouse.create({
            data: {
              businessId,
              branchId: branch.id,
              code: 'MAIN',
              name: 'Main warehouse',
            },
          });

          await transaction.businessSetting.create({
            data: { businessId, defaultWarehouseId: warehouse.id },
          });
          const startAt = new Date();
          const endAt = new Date(startAt.getTime() + 14 * 86400000);

          await transaction.subscription.create({
            data: {
              businessId,
              planId: plan.id,
              startAt,
              endAt,
              trialEndsAt: endAt,
              planSnapshot: {
                version: 1,
                code: plan.code,
                name: plan.name,
                currency: plan.currency,
                price: plan.price.toString(),
                billingCycle: plan.billingCycle,
                maxBranches: plan.maxBranches,
                maxWarehouses: plan.maxWarehouses,
                maxProducts: plan.maxProducts,
                maxEmployees: plan.maxEmployees,
                featureCodes: plan.featureCodes,
              },
            },
          });
          const user = await transaction.user.create({
            data: {
              businessId,
              roleId: role.id,
              username: dto.username,
              fullName: dto.fullName,
              email: dto.email,
              phone: dto.phone,
              passwordHash,
            },
            include: sessionUserInclude,
          });

          return this.sessions.issue(transaction, user);
        },
        { timeout: 10000 },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw conflict('BUSINESS_CODE_EXISTS', 'Business code is already in use');
      }

      throw error;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findFirst({
      where: {
        username: { equals: dto.username, mode: 'insensitive' },
        businesses: { code: { equals: dto.businessCode, mode: 'insensitive' } },
      },
      include: sessionUserInclude,
    });
    const validPassword = await this.passwords.verify(dto.password, user?.passwordHash ?? null);

    if (!user || !validPassword) {
      throw unauthorized('INVALID_CREDENTIALS', 'Business code, username or password is incorrect');
    }

    return this.prisma.$transaction(async (transaction) => {
      await this.lockUser(transaction, user.businessId, user.id);
      const current = await transaction.user.findUniqueOrThrow({
        where: { businessId_id: { businessId: user.businessId, id: user.id } },
        include: sessionUserInclude,
      });

      assertActiveUser(current);

      if (current.passwordHash !== user.passwordHash) {
        throw unauthorized(
          'INVALID_CREDENTIALS',
          'Business code, username or password is incorrect',
        );
      }

      return this.sessions.issue(transaction, current);
    });
  }

  async me(principal: AuthPrincipal) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { businessId_id: { businessId: principal.businessId, id: principal.userId } },
      include: sessionUserInclude,
    });

    return safeUser(user);
  }

  async logout(principal: AuthPrincipal) {
    await this.prisma.authSession.updateMany({
      where: {
        id: principal.sessionId,
        businessId: principal.businessId,
        userId: principal.userId,
      },
      data: { revokedAt: new Date() },
    });

    return { loggedOut: true };
  }

  async changePassword(principal: AuthPrincipal, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { businessId_id: { businessId: principal.businessId, id: principal.userId } },
    });

    if (!(await this.passwords.verify(dto.currentPassword, user.passwordHash))) {
      throw unauthorized('INVALID_CURRENT_PASSWORD', 'Current password is incorrect');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw badRequest('PASSWORD_UNCHANGED', 'New password must differ from the current password');
    }

    const passwordHash = await this.passwords.hash(dto.newPassword);

    await this.prisma.$transaction(async (transaction) => {
      await this.lockUser(transaction, user.businessId, user.id);
      const changed = await transaction.user.updateMany({
        where: { id: user.id, businessId: user.businessId, passwordHash: user.passwordHash },
        data: { passwordHash },
      });

      if (changed.count !== 1) {
        throw unauthorized('PASSWORD_CHANGED', 'Password changed; sign in again');
      }

      await this.revokeUserCredentials(transaction, user.businessId, user.id);
    });

    return { passwordChanged: true, signInRequired: true };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    this.delivery.assertAvailable();
    const user = await this.prisma.user.findFirst({
      where: {
        email: { equals: dto.email, mode: 'insensitive' },
        status: 'ACTIVE',
        roles: { status: 'ACTIVE' },
        businesses: { code: { equals: dto.businessCode, mode: 'insensitive' }, status: 'ACTIVE' },
      },
    });

    if (user) {
      const token = randomToken();
      const reset = await this.prisma.$transaction(async (transaction) => {
        await this.lockUser(transaction, user.businessId, user.id);
        await transaction.passwordResetToken.updateMany({
          where: { businessId: user.businessId, userId: user.id, usedAt: null },
          data: { usedAt: new Date() },
        });

        return transaction.passwordResetToken.create({
          data: {
            businessId: user.businessId,
            userId: user.id,
            tokenHash: tokenHash(token),
            expiresAt: new Date(Date.now() + RESET_TOKEN_SECONDS * 1000),
          },
        });
      });

      try {
        await this.delivery.send(user.email!, token);
      } catch {
        await this.prisma.passwordResetToken.update({
          where: { id: reset.id },
          data: { usedAt: new Date() },
        });

        throw serviceUnavailable(
          'PASSWORD_RESET_UNAVAILABLE',
          'Password reset delivery is unavailable',
        );
      }
    }

    return { accepted: true };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const reset = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: tokenHash(dto.token) },
    });

    if (!reset || reset.usedAt || reset.expiresAt <= new Date()) {
      throw badRequest('INVALID_RESET_TOKEN', 'Password reset token is invalid or expired');
    }

    const passwordHash = await this.passwords.hash(dto.newPassword);

    await this.prisma.$transaction(async (transaction) => {
      await this.lockUser(transaction, reset.businessId, reset.userId);
      const user = await transaction.user.findUniqueOrThrow({
        where: { businessId_id: { businessId: reset.businessId, id: reset.userId } },
        include: sessionUserInclude,
      });

      assertActiveUser(user);
      const claimed = await transaction.passwordResetToken.updateMany({
        where: {
          id: reset.id,
          tokenHash: tokenHash(dto.token),
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      });

      if (claimed.count !== 1) {
        throw badRequest('INVALID_RESET_TOKEN', 'Password reset token is invalid or expired');
      }

      await transaction.user.update({
        where: { businessId_id: { businessId: reset.businessId, id: reset.userId } },
        data: { passwordHash },
      });
      await this.revokeUserCredentials(transaction, reset.businessId, reset.userId);
    });

    return { passwordChanged: true, signInRequired: true };
  }

  private async lockUser(
    transaction: Prisma.TransactionClient,
    businessId: string,
    userId: string,
  ) {
    await transaction.$queryRaw`SELECT id FROM users WHERE business_id = ${businessId}::uuid AND id = ${userId}::uuid FOR UPDATE`;
  }

  private async revokeUserCredentials(
    transaction: Prisma.TransactionClient,
    businessId: string,
    userId: string,
  ) {
    const now = new Date();

    await transaction.authSession.updateMany({
      where: { businessId, userId, revokedAt: null },
      data: { revokedAt: now },
    });
    await transaction.passwordResetToken.updateMany({
      where: { businessId, userId, usedAt: null },
      data: { usedAt: now },
    });
  }
}
