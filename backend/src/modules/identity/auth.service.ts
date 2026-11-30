import { HttpStatus, Injectable } from '@nestjs/common';
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  badRequest,
  conflict,
  httpError,
  serviceUnavailable,
  unauthorized,
} from '../../common/http-errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  ChangePasswordDto,
  DeleteOwnAccountDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterBusinessDto,
  ResetPasswordDto,
  UpdateOwnProfileDto,
  VerifyRegistrationOtpDto,
} from './auth.dto.js';
import type { AuthPrincipal } from './auth.types.js';
import { RESET_TOKEN_SECONDS } from './auth.types.js';
import { DefaultRolesService } from './default-roles.service.js';
import { GoogleIdentity } from './google-identity.service.js';
import { LoginOtpDelivery } from './login-otp-delivery.service.js';
import { PasswordResetDelivery } from './password-reset-delivery.service.js';
import { PasswordService } from './password.service.js';
import {
  assertActiveUser,
  randomToken,
  safeUser,
  SessionService,
  sessionUserInclude,
  tokenHash,
  type SessionUser,
} from './session.service.js';

const OTP_WINDOW_MS = 10 * 60_000;
const OTP_RESEND_MS = 60_000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_SENDS = 3;

function otpHash(secret: string, ...values: string[]) {
  return createHmac('sha256', secret).update(JSON.stringify(values)).digest('hex');
}

function invalidOtp() {
  return unauthorized('INVALID_AUTH_OTP', 'Mã OTP không hợp lệ, đã hết hạn hoặc đã được dùng.');
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly delivery: PasswordResetDelivery,
    private readonly defaultRoles: DefaultRolesService,
    private readonly audit: AuditService,
    private readonly otpDelivery: LoginOtpDelivery,
    private readonly google: GoogleIdentity,
  ) {}

  private generateBusinessCode() {
    return `BIZ_${randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase()}`;
  }

  private async register(transaction: Prisma.TransactionClient, dto: RegisterBusinessDto) {
    const passwordHash = await this.passwords.hash(dto.password);
    const businessCode = this.generateBusinessCode();

    await this.assertRegistrationAvailable(transaction, dto);

    const plan = await transaction.subscriptionPlan.findUnique({ where: { code: 'TRIAL' } });

    if (
      !plan ||
      plan.status !== 'ACTIVE' ||
      !plan.price.isZero() ||
      plan.maxBranches < 1 ||
      plan.maxWarehouses < 1 ||
      plan.maxEmployees < 1
    ) {
      throw serviceUnavailable('REGISTRATION_UNAVAILABLE', 'Registration is not configured');
    }

    const business = await transaction.business.create({
      data: {
        code: businessCode,
        name: dto.businessName,
        taxCode: dto.taxCode,
      },
    });
    const businessId = business.id;
    const { managerRoleId } = await this.defaultRoles.provision(transaction, businessId);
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
    const endAt = new Date(startAt.getTime() + 7 * 86400000);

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
        roleId: managerRoleId,
        username: dto.username,
        fullName: dto.fullName,
        email: dto.email,
        phone: dto.phone,
        passwordHash,
      },
      include: sessionUserInclude,
    });

    await this.audit.record(
      transaction,
      {
        businessId,
        userId: user.id,
        branchId: null,
      },
      {
        action: 'auth.register',
        resource: 'Business',
        resourceId: businessId,
        after: business,
      },
    );

    return this.sessions.issue(transaction, user);
  }

  private async assertRegistrationAvailable(
    transaction: Prisma.TransactionClient,
    dto: RegisterBusinessDto,
  ) {
    const existingUser = await transaction.user.findFirst({
      where: {
        OR: [
          { username: { equals: dto.username, mode: 'insensitive' } },
          { email: { equals: dto.email, mode: 'insensitive' } },
        ],
      },
      select: { id: true },
    });

    if (existingUser) {
      throw conflict('ACCOUNT_EXISTS', 'Username or email is already registered');
    }
  }

  private registrationBinding(secret: string, dto: RegisterBusinessDto) {
    return otpHash(
      secret,
      dto.email,
      dto.username,
      dto.password,
      dto.businessName,
      dto.fullName,
      dto.phone ?? '',
      dto.taxCode ?? '',
    );
  }

  async requestRegistrationOtp(dto: RegisterBusinessDto) {
    const { secret } = this.otpDelivery.settings();
    const lock = 'registration-otp:' + dto.email;

    return this.prisma.$transaction(
      async (transaction) => {
        await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock}, 0))::text`;
        await this.assertRegistrationAvailable(transaction, dto);
        const previous = await transaction.registrationOtpChallenge.findUnique({
          where: { email: dto.email },
        });
        const { data, code } = this.newOtp(secret, this.registrationBinding(secret, dto), previous);

        await transaction.registrationOtpChallenge.upsert({
          where: { email: dto.email },
          create: { email: dto.email, ...data },
          update: data,
        });
        await this.otpDelivery.send(dto.email, code, randomUUID(), 'registration');

        return { challengeId: data.id };
      },
      { timeout: 15000 },
    );
  }

  async verifyRegistrationOtp(dto: VerifyRegistrationOtpDto) {
    const { secret } = this.otpDelivery.settings();
    const { registration, challengeId, code } = dto;
    const lock = 'registration-otp:' + registration.email;
    const usernameLock = 'registration-username:' + registration.username;
    const session = await this.prisma.$transaction(
      async (transaction) => {
        await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock}, 0))::text`;
        const challenge = await transaction.registrationOtpChallenge.findUnique({
          where: { id: challengeId },
        });

        if (
          !challenge ||
          challenge.usedAt ||
          challenge.expiresAt.getTime() <= Date.now() ||
          challenge.attempts >= OTP_MAX_ATTEMPTS ||
          challenge.binding !== this.registrationBinding(secret, registration)
        ) {
          throw invalidOtp();
        }

        const valid = this.matchesOtp(secret, challengeId, challenge.codeHash, code);

        await transaction.registrationOtpChallenge.update({
          where: { id: challengeId },
          data: { attempts: { increment: 1 }, ...(valid ? { usedAt: new Date() } : {}) },
        });

        if (!valid) {
          return null;
        }

        await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${usernameLock}, 0))::text`;

        return this.register(transaction, registration);
      },
      { timeout: 15000 },
    );

    if (!session) {
      throw invalidOtp();
    }

    return session;
  }

  private async loginCandidate(dto: LoginDto) {
    const candidates = await this.prisma.user.findMany({
      where: {
        username: { equals: dto.username, mode: 'insensitive' },
      },
      include: sessionUserInclude,
    });
    let user: (typeof candidates)[number] | null = null;
    let validMatches = 0;

    for (const candidate of candidates) {
      const validPassword = await this.passwords.verify(dto.password, candidate.passwordHash);

      if (!validPassword) {
        continue;
      }

      user = candidate;
      validMatches += 1;
    }

    if (!user || validMatches !== 1) {
      throw unauthorized('INVALID_CREDENTIALS', 'Username or password is incorrect');
    }

    return user;
  }

  async login(dto: LoginDto) {
    const user = await this.loginCandidate(dto);

    return this.prisma.$transaction(async (transaction) => {
      await this.lockUser(transaction, user.businessId, user.id);
      const current = await transaction.user.findUniqueOrThrow({
        where: { businessId_id: { businessId: user.businessId, id: user.id } },
        include: sessionUserInclude,
      });

      assertActiveUser(current);

      if (current.passwordHash !== user.passwordHash) {
        throw unauthorized('INVALID_CREDENTIALS', 'Username or password is incorrect');
      }

      await this.audit.record(
        transaction,
        {
          businessId: current.businessId,
          userId: current.id,
          branchId: current.branchId,
        },
        {
          action: 'auth.login',
          resource: 'User',
          resourceId: current.id,
        },
      );

      return this.sessions.issue(transaction, current);
    });
  }

  async requestGoogleOtp(credential: string) {
    const { secret } = this.otpDelivery.settings();
    const email = await this.google.gmail(credential);

    const candidates = await this.prisma.user.findMany({
      where: { email: { equals: email, mode: 'insensitive' } },
      take: 2,
    });
    const candidate = candidates[0];

    if (!candidate || candidates.length !== 1) {
      throw unauthorized(
        'GOOGLE_ACCOUNT_UNAVAILABLE',
        'Không tìm thấy tài khoản iKiot phù hợp với Gmail này.',
      );
    }

    return this.prisma.$transaction(
      async (transaction) => {
        const user = await this.otpUser(transaction, candidate.businessId, candidate.id);

        if (user.email?.toLowerCase() !== email) {
          throw unauthorized('GOOGLE_ACCOUNT_UNAVAILABLE', 'Email của tài khoản đã thay đổi.');
        }

        return this.sendLoginOtp(transaction, user, secret);
      },
      { timeout: 15000 },
    );
  }

  async resendLoginOtp(challengeId: string) {
    const { secret } = this.otpDelivery.settings();

    return this.withOtpChallenge(challengeId, secret, (transaction, user) =>
      this.sendLoginOtp(transaction, user, secret, challengeId),
    );
  }

  async verifyLoginOtp(challengeId: string, code: string) {
    const { secret } = this.otpDelivery.settings();
    const session = await this.withOtpChallenge(
      challengeId,
      secret,
      async (transaction, user, challenge) => {
        const valid = this.matchesOtp(secret, challengeId, challenge.codeHash, code);

        await transaction.loginOtpChallenge.update({
          where: { id: challengeId },
          data: { attempts: { increment: 1 }, ...(valid ? { usedAt: new Date() } : {}) },
        });

        if (!valid) {
          return null;
        }

        await this.audit.record(
          transaction,
          { businessId: user.businessId, userId: user.id, branchId: user.branchId },
          { action: 'auth.login', resource: 'User', resourceId: user.id },
        );

        return this.sessions.issue(transaction, user);
      },
    );

    if (!session) {
      throw invalidOtp();
    }

    return session;
  }

  private async otpUser(transaction: Prisma.TransactionClient, businessId: string, userId: string) {
    await this.lockUser(transaction, businessId, userId);
    const user = await transaction.user.findUniqueOrThrow({
      where: { businessId_id: { businessId, id: userId } },
      include: sessionUserInclude,
    });

    assertActiveUser(user);

    return user;
  }

  private otpBinding(secret: string, user: SessionUser) {
    return otpHash(secret, user.id, user.email ?? '', user.passwordHash);
  }

  private matchesOtp(secret: string, challengeId: string, hash: string, code: string) {
    const submitted = otpHash(secret, challengeId, code);

    return timingSafeEqual(Buffer.from(submitted, 'hex'), Buffer.from(hash, 'hex'));
  }

  private async withOtpChallenge<T>(
    challengeId: string,
    secret: string,
    action: (
      transaction: Prisma.TransactionClient,
      user: SessionUser,
      challenge: Prisma.LoginOtpChallengeGetPayload<object>,
    ) => Promise<T>,
  ) {
    return this.prisma.$transaction(
      async (transaction) => {
        const locator = await transaction.loginOtpChallenge.findUnique({
          where: { id: challengeId },
        });

        if (!locator) {
          throw invalidOtp();
        }

        const user = await this.otpUser(transaction, locator.businessId, locator.userId);
        const challenge = await transaction.loginOtpChallenge.findUnique({
          where: { id: challengeId },
        });

        if (
          !challenge ||
          challenge.usedAt ||
          challenge.expiresAt.getTime() <= Date.now() ||
          challenge.attempts >= OTP_MAX_ATTEMPTS ||
          challenge.binding !== this.otpBinding(secret, user)
        ) {
          throw invalidOtp();
        }

        return action(transaction, user, challenge);
      },
      { timeout: 15000 },
    );
  }

  private async sendLoginOtp(
    transaction: Prisma.TransactionClient,
    user: SessionUser,
    secret: string,
    existingId?: string,
  ) {
    if (!user.email) {
      throw badRequest('LOGIN_OTP_EMAIL_MISSING', 'Tài khoản chưa có email để nhận mã OTP.');
    }

    const key = { businessId: user.businessId, userId: user.id };
    const previous = await transaction.loginOtpChallenge.findUnique({
      where: { businessId_userId: key },
    });
    const { data, code } = this.newOtp(secret, this.otpBinding(secret, user), previous, existingId);

    await transaction.loginOtpChallenge.upsert({
      where: { businessId_userId: key },
      create: { ...key, ...data },
      update: data,
    });
    await this.otpDelivery.send(user.email, code, randomUUID());

    return { challengeId: data.id };
  }

  private newOtp(
    secret: string,
    binding: string,
    previous: { expiresAt: Date; sentAt: Date; sends: number; attempts: number } | null,
    existingId?: string,
  ) {
    const now = Date.now();
    const currentWindow = previous && previous.expiresAt.getTime() > now ? previous : null;

    if (
      currentWindow &&
      (currentWindow.sentAt.getTime() + OTP_RESEND_MS > now ||
        currentWindow.sends >= OTP_MAX_SENDS ||
        currentWindow.attempts >= OTP_MAX_ATTEMPTS)
    ) {
      throw httpError(
        HttpStatus.TOO_MANY_REQUESTS,
        'LOGIN_OTP_RATE_LIMITED',
        'Vui lòng chờ trước khi yêu cầu mã mới.',
      );
    }

    const challengeId = existingId ?? randomUUID();
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const data = {
      id: challengeId,
      binding,
      codeHash: otpHash(secret, challengeId, code),
      expiresAt: currentWindow?.expiresAt ?? new Date(now + OTP_WINDOW_MS),
      sentAt: new Date(now),
      sends: (currentWindow?.sends ?? 0) + 1,
      attempts: currentWindow?.attempts ?? 0,
      usedAt: null,
    };

    return { data, code };
  }

  async me(principal: AuthPrincipal) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { businessId_id: { businessId: principal.businessId, id: principal.userId } },
      include: sessionUserInclude,
    });

    return safeUser(user);
  }

  async updateMe(principal: AuthPrincipal, dto: UpdateOwnProfileDto) {
    const firstName = dto.firstName.trim();
    const lastName = dto.lastName.trim();

    if (!firstName || !lastName) {
      throw badRequest('INVALID_PROFILE', 'First and last name are required');
    }

    const user = await this.prisma.user.update({
      where: { businessId_id: { businessId: principal.businessId, id: principal.userId } },
      data: {
        firstName,
        lastName,
        fullName: `${firstName} ${lastName}`,
        email: dto.email?.trim() || null,
        gender: dto.gender || null,
        dob: dto.dob ? new Date(dto.dob) : null,
        address: dto.address?.trim() || null,
      },
      include: sessionUserInclude,
    });

    return safeUser(user);
  }

  async deleteMe(principal: AuthPrincipal, dto: DeleteOwnAccountDto) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { businessId_id: { businessId: principal.businessId, id: principal.userId } },
    });

    if (!(await this.passwords.verify(dto.password, user.passwordHash))) {
      throw unauthorized('INVALID_CURRENT_PASSWORD', 'Current password is incorrect');
    }

    await this.prisma.$transaction(async (transaction) => {
      await this.lockUser(transaction, principal.businessId, principal.userId);
      const changed = await transaction.user.updateMany({
        where: { id: principal.userId, businessId: principal.businessId, status: 'ACTIVE' },
        data: { status: 'INACTIVE' },
      });

      if (changed.count !== 1) {
        throw unauthorized('ACCOUNT_UNAVAILABLE', 'Account is unavailable');
      }

      await transaction.authSession.updateMany({
        where: { businessId: principal.businessId, userId: principal.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.record(transaction, principal, {
        action: 'auth.deleteAccount',
        resource: 'User',
        resourceId: principal.userId,
      });
    });

    return { loggedOut: true };
  }

  async logout(principal: AuthPrincipal) {
    await this.prisma.$transaction(async (transaction) => {
      await transaction.authSession.updateMany({
        where: {
          id: principal.sessionId,
          businessId: principal.businessId,
          userId: principal.userId,
        },
        data: { revokedAt: new Date() },
      });
      await this.audit.record(transaction, principal, {
        action: 'auth.logout',
        resource: 'User',
        resourceId: principal.userId,
      });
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
      await this.audit.record(transaction, principal, {
        action: 'auth.changePassword',
        resource: 'User',
        resourceId: user.id,
        after: { passwordChanged: true, sessionsRevoked: true },
      });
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
      await this.audit.record(
        transaction,
        {
          businessId: user.businessId,
          userId: user.id,
          branchId: user.branchId,
        },
        {
          action: 'auth.resetPassword',
          resource: 'User',
          resourceId: user.id,
          after: { passwordChanged: true, sessionsRevoked: true },
        },
      );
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
