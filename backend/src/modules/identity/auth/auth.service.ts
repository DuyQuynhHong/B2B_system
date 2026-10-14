import { HttpStatus, Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { ChangePasswordDto } from './dto/change-password.dto.js';
import type { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RefreshTokenDto } from './dto/refresh-token.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';
import { identityError } from '../common/identity.errors.js';
import type { AuthenticatedUser } from '../common/identity.types.js';
import type { UserResponse } from '../users/interfaces/user-response.interface.js';
import { toUserResponse } from '../users/user.mapper.js';
import type { AuthResponse } from './interfaces/auth-response.interface.js';
import { AuthRepository } from './auth.repository.js';
import { PasswordResetMailer } from './password-reset-mailer.service.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';

const REFRESH_TOKEN_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const REFRESH_FAMILY_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
const RESET_TOKEN_LIFETIME_MS = 15 * 60 * 1000;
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
      throw identityError(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Username or password is incorrect');
    }
    if (user.status !== 'ACTIVE') {
      throw identityError(HttpStatus.FORBIDDEN, 'ACCOUNT_UNAVAILABLE', 'Account is not active');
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
    if (!user) throw identityError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'User was not found');
    return toUserResponse(user);
  }

  async changePassword(actor: AuthenticatedUser, dto: ChangePasswordDto): Promise<{ message: string }> {
    const user = await this.repository.findPasswordHash(actor.id);
    if (!user || !(await this.passwords.verify(dto.currentPassword, user.password_hash))) {
      throw identityError(HttpStatus.BAD_REQUEST, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw identityError(HttpStatus.BAD_REQUEST, 'PASSWORD_UNCHANGED', 'New password must be different');
    }
    const passwordHash = await this.passwords.hash(dto.newPassword);
    await this.repository.changePasswordAndRevokeSessions(actor.id, passwordHash);
    return { message: 'Password changed successfully; all sessions have been signed out' };
  }

  async logout(actor: AuthenticatedUser, dto: RefreshTokenDto): Promise<{ message: string }> {
    const revoked = await this.repository.revokeFamilyForToken({
      familyId: actor.sessionId,
      userId: actor.id,
      tokenHash: tokenHash(dto.refreshToken),
    });
    if (!revoked) {
      throw identityError(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid');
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
    if (rotated.status === 'reused') {
      throw identityError(HttpStatus.UNAUTHORIZED, 'REFRESH_TOKEN_REUSED', 'Refresh token has already been used');
    }
    if (rotated.status === 'invalid') {
      throw identityError(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
    }
    return this.authResponse(toUserResponse(rotated.token.users), refreshToken, rotated.token.family_id, accessTokenId);
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const message = 'If the email belongs to an account, a password reset link has been sent';
    const user = await this.repository.findActiveUserByEmail(dto.email);
    if (!user) return { message };

    const token = newOpaqueToken();
    const reset = await this.repository.createResetToken(
      user.id, tokenHash(token), new Date(Date.now() + RESET_TOKEN_LIFETIME_MS),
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
      throw identityError(HttpStatus.BAD_REQUEST, 'RESET_TOKEN_MISMATCH', 'Reset token does not match the URL');
    }
    const reset = await this.repository.findResetToken(tokenHash(token));
    if (!reset || reset.used_at || reset.expires_at <= new Date()) {
      throw identityError(HttpStatus.BAD_REQUEST, 'INVALID_RESET_TOKEN', 'Password reset token is invalid or expired');
    }
    const passwordHash = await this.passwords.hash(dto.newPassword);
    const consumed = await this.repository.resetPasswordAndRevokeSessions({
      resetId: reset.id, userId: reset.user_id, passwordHash,
    });
    if (!consumed) {
      throw identityError(HttpStatus.BAD_REQUEST, 'RESET_TOKEN_USED', 'Password reset token has already been used');
    }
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
