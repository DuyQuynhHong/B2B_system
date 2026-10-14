import { HttpStatus, Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service.js';
import type {
  ChangePasswordDto, ForgotPasswordDto, LoginDto, RefreshTokenDto, ResetPasswordDto,
} from './dto/auth.dto.js';
import { identityError } from './identity.errors.js';
import { mapUser, userSelect } from './identity.mapper.js';
import type { AuthenticatedUser, UserResponse } from './identity.types.js';
import { PasswordResetMailer } from './password-reset-mailer.service.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: UserResponse;
}

const REFRESH_TOKEN_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
const RESET_TOKEN_LIFETIME_MS = 15 * 60 * 1000;
const tokenHash = (token: string): string => createHash('sha256').update(token).digest('hex');
const newOpaqueToken = (): string => randomBytes(48).toString('base64url');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly resetMailer: PasswordResetMailer,
  ) {}

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.prisma.users.findUnique({
      where: { username: dto.username },
      select: { ...userSelect, password_hash: true },
    });
    const valid = user ? await this.passwords.verify(dto.password, user.password_hash) : false;
    if (!user || !valid) {
      throw identityError(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Username or password is incorrect');
    }
    if (user.status !== 'ACTIVE') {
      throw identityError(HttpStatus.FORBIDDEN, 'ACCOUNT_UNAVAILABLE', 'Account is not active');
    }
    const refreshToken = newOpaqueToken();
    const sessionId = randomUUID();
    const accessTokenId = randomUUID();
    await this.prisma.auth_sessions.create({
      data: {
        id: sessionId,
        user_id: user.id,
        refresh_token_hash: tokenHash(refreshToken),
        access_token_jti: accessTokenId,
        refresh_expires_at: new Date(Date.now() + REFRESH_TOKEN_LIFETIME_MS),
      },
    });
    return this.authResponse(mapUser(user), refreshToken, sessionId, accessTokenId);
  }

  async me(actor: AuthenticatedUser): Promise<UserResponse> {
    const user = await this.prisma.users.findUnique({ where: { id: actor.id }, select: userSelect });
    if (!user) throw identityError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'User was not found');
    return mapUser(user);
  }

  async changePassword(actor: AuthenticatedUser, dto: ChangePasswordDto): Promise<{ message: string }> {
    const user = await this.prisma.users.findUnique({
      where: { id: actor.id }, select: { password_hash: true },
    });
    if (!user || !(await this.passwords.verify(dto.currentPassword, user.password_hash))) {
      throw identityError(HttpStatus.BAD_REQUEST, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw identityError(HttpStatus.BAD_REQUEST, 'PASSWORD_UNCHANGED', 'New password must be different');
    }
    const passwordHash = await this.passwords.hash(dto.newPassword);
    await this.prisma.$transaction(async (transaction) => {
      await transaction.users.update({ where: { id: actor.id }, data: { password_hash: passwordHash } });
      await transaction.auth_sessions.updateMany({
        where: { user_id: actor.id, revoked_at: null }, data: { revoked_at: new Date() },
      });
    });
    return { message: 'Password changed successfully; all sessions have been signed out' };
  }

  async logout(actor: AuthenticatedUser, dto: RefreshTokenDto): Promise<{ message: string }> {
    const result = await this.prisma.auth_sessions.updateMany({
      where: {
        id: actor.sessionId,
        user_id: actor.id,
        access_token_jti: actor.accessTokenId,
        refresh_token_hash: tokenHash(dto.refreshToken),
        revoked_at: null,
      },
      data: { revoked_at: new Date() },
    });
    if (result.count !== 1) {
      throw identityError(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid');
    }
    return { message: 'Logged out successfully' };
  }

  async refresh(dto: RefreshTokenDto): Promise<AuthResponse> {
    const currentHash = tokenHash(dto.refreshToken);
    const session = await this.prisma.auth_sessions.findUnique({
      where: { refresh_token_hash: currentHash },
      select: {
        id: true,
        user_id: true,
        revoked_at: true,
        refresh_expires_at: true,
        users: { select: userSelect },
      },
    });
    if (!session || session.revoked_at || session.refresh_expires_at <= new Date()
      || session.users.status !== 'ACTIVE') {
      throw identityError(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
    }

    const refreshToken = newOpaqueToken();
    const accessTokenId = randomUUID();
    const rotated = await this.prisma.auth_sessions.updateMany({
      where: { id: session.id, refresh_token_hash: currentHash, revoked_at: null },
      data: {
        refresh_token_hash: tokenHash(refreshToken),
        access_token_jti: accessTokenId,
        refresh_expires_at: new Date(Date.now() + REFRESH_TOKEN_LIFETIME_MS),
      },
    });
    if (rotated.count !== 1) {
      throw identityError(HttpStatus.UNAUTHORIZED, 'REFRESH_TOKEN_REUSED', 'Refresh token has already been used');
    }
    return this.authResponse(mapUser(session.users), refreshToken, session.id, accessTokenId);
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const message = 'If the email belongs to an account, a password reset link has been sent';
    const user = await this.prisma.users.findFirst({
      where: { email: { equals: dto.email, mode: 'insensitive' }, status: 'ACTIVE' },
      select: { id: true, email: true },
    });
    if (!user) return { message };

    const token = newOpaqueToken();
    const reset = await this.prisma.$transaction(async (transaction) => {
      await transaction.password_reset_tokens.updateMany({
        where: { user_id: user.id, used_at: null }, data: { used_at: new Date() },
      });
      return transaction.password_reset_tokens.create({
        data: {
          user_id: user.id,
          token_hash: tokenHash(token),
          expires_at: new Date(Date.now() + RESET_TOKEN_LIFETIME_MS),
        },
        select: { id: true },
      });
    });
    try {
      await this.resetMailer.send(user.email, token);
    } catch {
      await this.prisma.password_reset_tokens.delete({ where: { id: reset.id } });
    }
    return { message };
  }

  async resetPassword(token: string, dto: ResetPasswordDto): Promise<{ message: string }> {
    const reset = await this.prisma.password_reset_tokens.findUnique({
      where: { token_hash: tokenHash(token) }, select: { id: true, user_id: true, expires_at: true, used_at: true },
    });
    if (!reset || reset.used_at || reset.expires_at <= new Date()) {
      throw identityError(HttpStatus.BAD_REQUEST, 'INVALID_RESET_TOKEN', 'Password reset token is invalid or expired');
    }
    const passwordHash = await this.passwords.hash(dto.newPassword);
    await this.prisma.$transaction(async (transaction) => {
      const consumed = await transaction.password_reset_tokens.updateMany({
        where: { id: reset.id, used_at: null, expires_at: { gt: new Date() } }, data: { used_at: new Date() },
      });
      if (consumed.count !== 1) {
        throw identityError(HttpStatus.BAD_REQUEST, 'RESET_TOKEN_USED', 'Password reset token has already been used');
      }
      await transaction.users.update({ where: { id: reset.user_id }, data: { password_hash: passwordHash } });
      await transaction.auth_sessions.updateMany({
        where: { user_id: reset.user_id, revoked_at: null }, data: { revoked_at: new Date() },
      });
    });
    return { message: 'Password reset successfully; all sessions have been signed out' };
  }

  private authResponse(
    user: UserResponse, refreshToken: string, sessionId: string, accessTokenId: string,
  ): AuthResponse {
    return {
      accessToken: this.tokens.sign({
        id: user.id, username: user.username, role: user.role, sessionId, accessTokenId,
      }),
      refreshToken,
      user,
    };
  }
}
