import { Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { isPrismaError } from '../../../common/prisma-errors.js';
import { userError } from '../users/users.errors.js';
import type { ChangePasswordDto } from './dto/change-password.dto.js';
import type { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RefreshTokenDto } from './dto/refresh-token.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';
import type { AuthenticatedUser } from '../common/identity.types.js';
import type { UserResponse } from '../users/interfaces/user-response.interface.js';
import { toUserResponse } from '../users/user.mapper.js';
import type { AuthResponse } from './interfaces/auth-response.interface.js';
import { AuthRepository } from './auth.repository.js';
import { PasswordResetMailer } from './password-reset-mailer.service.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';
import { authError } from './auth.errors.js';
import {
  REFRESH_TOKEN_LIFETIME_MS,
  REFRESH_FAMILY_LIFETIME_MS,
  RESET_TOKEN_LIFETIME_MS,
} from './auth.constants.js';

const tokenHash = (token: string): string => createHash('sha256').update(token).digest('hex');
const newOpaqueToken = (): string => randomBytes(48).toString('base64url');

@Injectable()
export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly resetMailer: PasswordResetMailer,
  ) {}

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.repository.findUserForLogin(dto.username);
    const valid = user ? await this.passwords.verify(dto.password, user.password_hash) : false;

    if (!user || !valid) {
      throw authError('INVALID_CREDENTIALS');
    }

    if (user.status === 'LOCKED') {
      throw authError('ACCOUNT_LOCKED');
    }

    if (user.status !== 'ACTIVE') {
      throw authError('ACCOUNT_INACTIVE');
    }

    const refreshToken = newOpaqueToken();
    const familyId = randomUUID();
    const accessTokenId = randomUUID();

    await this.repository.createRefreshToken({
      id: randomUUID(),
      userId: user.id,
      tokenHash: tokenHash(refreshToken),
      familyId,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_LIFETIME_MS),
      familyExpiresAt: new Date(Date.now() + REFRESH_FAMILY_LIFETIME_MS),
    });

    return this.authResponse(toUserResponse(user), refreshToken, familyId, accessTokenId);
  }

  async me(actor: AuthenticatedUser): Promise<UserResponse> {
    const user = await this.repository.findUserById(actor.id);

    if (!user) {
      throw userError('USER_NOT_FOUND');
    }

    return toUserResponse(user);
  }

  async changePassword(
    actor: AuthenticatedUser,
    dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    const user = await this.repository.findPasswordHash(actor.id);

    if (!user) {
      throw userError('USER_NOT_FOUND');
    }

    if (!(await this.passwords.verify(dto.currentPassword, user.password_hash))) {
      throw authError('INVALID_CURRENT_PASSWORD');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw authError('PASSWORD_UNCHANGED');
    }

    const passwordHash = await this.passwords.hash(dto.newPassword);

    try {
      await this.repository.changePasswordAndRevokeSessions(actor.id, passwordHash);
    } catch (error) {
      if (isPrismaError(error, 'P2025')) {
        throw userError('USER_NOT_FOUND');
      }

      throw error;
    }

    return { message: 'Password changed successfully; all sessions have been signed out' };
  }

  async logout(actor: AuthenticatedUser, dto: RefreshTokenDto): Promise<{ message: string }> {
    const revoked = await this.repository.revokeFamilyForToken({
      familyId: actor.sessionId,
      userId: actor.id,
      tokenHash: tokenHash(dto.refreshToken),
    });

    if (!revoked) {
      throw authError('INVALID_REFRESH_TOKEN');
    }

    return { message: 'Logged out successfully' };
  }

  async refresh(dto: RefreshTokenDto): Promise<AuthResponse> {
    const currentHash = tokenHash(dto.refreshToken);
    const refreshToken = newOpaqueToken();
    const accessTokenId = randomUUID();
    const rotated = await this.repository.rotateRefreshToken({
      currentHash,
      newId: randomUUID(),
      newHash: tokenHash(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_LIFETIME_MS),
    });

    switch (rotated.status) {
      case 'reused':
        throw authError('REFRESH_TOKEN_REUSED');
      case 'invalid':
        throw authError('INVALID_REFRESH_TOKEN');
      case 'expired':
        throw authError('REFRESH_TOKEN_EXPIRED');
      case 'session_expired':
        throw authError('SESSION_EXPIRED');
      case 'revoked':
        throw authError('SESSION_REVOKED');
      case 'locked':
        throw authError('ACCOUNT_LOCKED');
      case 'inactive':
        throw authError('ACCOUNT_INACTIVE');
    }

    return this.authResponse(
      toUserResponse(rotated.token.users),
      refreshToken,
      rotated.token.family_id,
      accessTokenId,
    );
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const message =
      'If this email belongs to an active account, check your inbox for password reset instructions';
    const user = await this.repository.findActiveUserByEmail(dto.email);

    if (!user) {
      return { message };
    }

    const token = newOpaqueToken();
    const reset = await this.repository.createResetToken(
      user.id,
      tokenHash(token),
      new Date(Date.now() + RESET_TOKEN_LIFETIME_MS),
    );

    try {
      await this.resetMailer.send(user.email, token);
    } catch {
      await this.repository.deleteResetToken(reset.id);
    }

    return { message };
  }

  async resetPassword(token: string, dto: ResetPasswordDto): Promise<{ message: string }> {
    if (dto.token !== token) {
      throw authError('RESET_TOKEN_MISMATCH');
    }

    const reset = await this.repository.findResetToken(tokenHash(token));

    if (!reset) {
      throw authError('INVALID_RESET_TOKEN');
    }

    if (reset.used_at) {
      throw authError('RESET_TOKEN_USED');
    }

    if (reset.expires_at <= new Date()) {
      throw authError('RESET_TOKEN_EXPIRED');
    }

    const passwordHash = await this.passwords.hash(dto.newPassword);
    const consumed = await this.repository.resetPasswordAndRevokeSessions({
      resetId: reset.id,
      userId: reset.user_id,
      passwordHash,
    });

    if (!consumed) {
      const current = await this.repository.findResetToken(tokenHash(token));

      if (!current) {
        throw authError('INVALID_RESET_TOKEN');
      }

      if (current.used_at) {
        throw authError('RESET_TOKEN_USED');
      }

      throw authError('RESET_TOKEN_EXPIRED');
    }

    return { message: 'Password reset successfully; all sessions have been signed out' };
  }

  private authResponse(
    user: UserResponse,
    refreshToken: string,
    sessionId: string,
    accessTokenId: string,
  ): AuthResponse {
    return {
      accessToken: this.tokens.sign({
        id: user.id,
        username: user.username,
        role: user.role,
        sessionId,
        accessTokenId,
      }),
      refreshToken,
      user,
    };
  }
}
