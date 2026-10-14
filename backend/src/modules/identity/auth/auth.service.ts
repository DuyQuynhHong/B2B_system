import { HttpStatus, Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type {
  ChangePasswordDto, ForgotPasswordDto, LoginDto, RefreshTokenDto, ResetPasswordDto,
} from './dto/auth.dto.js';
import { identityError } from '../common/identity.errors.js';
import { mapUser } from '../common/identity.mapper.js';
import type { AuthenticatedUser, UserResponse } from '../common/identity.types.js';
import { AuthRepository } from './auth.repository.js';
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
    const sessionId = randomUUID();
    const accessTokenId = randomUUID();
    await this.repository.createSession({
      id: sessionId,
      userId: user.id,
      refreshTokenHash: tokenHash(refreshToken),
      accessTokenId,
      refreshExpiresAt: new Date(Date.now() + REFRESH_TOKEN_LIFETIME_MS),
    });
    return this.authResponse(mapUser(user), refreshToken, sessionId, accessTokenId);
  }

  async me(actor: AuthenticatedUser): Promise<UserResponse> {
    const user = await this.repository.findUserById(actor.id);
    if (!user) throw identityError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'User was not found');
    return mapUser(user);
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
    const result = await this.repository.revokeSession({
      sessionId: actor.sessionId,
      userId: actor.id,
      accessTokenId: actor.accessTokenId,
      refreshTokenHash: tokenHash(dto.refreshToken),
    });
    if (result.count !== 1) {
      throw identityError(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid');
    }
    return { message: 'Logged out successfully' };
  }

  async refresh(dto: RefreshTokenDto): Promise<AuthResponse> {
    const currentHash = tokenHash(dto.refreshToken);
    const session = await this.repository.findSessionByRefreshHash(currentHash);
    if (!session || session.revoked_at || session.refresh_expires_at <= new Date()
      || session.users.status !== 'ACTIVE') {
      throw identityError(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired');
    }

    const refreshToken = newOpaqueToken();
    const accessTokenId = randomUUID();
    const rotated = await this.repository.rotateSession({
      sessionId: session.id,
      currentRefreshHash: currentHash,
      newRefreshHash: tokenHash(refreshToken),
      accessTokenId,
      refreshExpiresAt: new Date(Date.now() + REFRESH_TOKEN_LIFETIME_MS),
    });
    if (rotated.count !== 1) {
      throw identityError(HttpStatus.UNAUTHORIZED, 'REFRESH_TOKEN_REUSED', 'Refresh token has already been used');
    }
    return this.authResponse(mapUser(session.users), refreshToken, session.id, accessTokenId);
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
