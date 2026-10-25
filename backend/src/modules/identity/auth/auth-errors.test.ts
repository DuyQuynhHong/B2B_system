import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AuthRepository } from './auth.repository.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';
import { PasswordResetMailer } from './password-reset-mailer.service.js';
import { PrismaService } from '../../../database/prisma.service.js';

function expectError(status: number, code: string, message: string) {
  return (error: unknown) => error instanceof HttpException && error.getStatus() === status
    && JSON.stringify(error.getResponse()) === JSON.stringify({ code, message });
}

type RepositoryMock = {
  [K in 'rotateRefreshToken' | 'findResetToken']?: (...args: Parameters<AuthRepository[K]>) => Promise<Awaited<ReturnType<AuthRepository[K]>>>;
};

function service(repository: RepositoryMock) {
  return new AuthService(repository as unknown as AuthRepository, new PasswordService(), {} as TokenService, {} as PasswordResetMailer);
}

test('refresh preserves distinct repository failures as the correct HTTP error', async () => {
  const cases = [
    ['invalid', 401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid; sign in again'],
    ['expired', 401, 'REFRESH_TOKEN_EXPIRED', 'Refresh token has expired; sign in again'],
    ['session_expired', 401, 'SESSION_EXPIRED', 'Session has expired; sign in again'],
    ['revoked', 401, 'SESSION_REVOKED', 'Session has been revoked; sign in again'],
    ['locked', 403, 'ACCOUNT_LOCKED', 'Your account is locked; contact an administrator'],
    ['inactive', 403, 'ACCOUNT_INACTIVE', 'Your account is inactive; contact an administrator'],
    ['reused', 401, 'REFRESH_TOKEN_REUSED', 'Refresh token has already been used; this session was revoked; sign in again'],
  ] as const;
  for (const [status, httpStatus, code, message] of cases) {
    const auth = service({ rotateRefreshToken: async () => ({ status }) });
    await assert.rejects(auth.refresh({ refreshToken: 'test-token' }), expectError(httpStatus, code, message));
  }
});

test('reset distinguishes invalid, used and expired links without updating passwords', async () => {
  const now = Date.now();
  const token = { id: 'reset-id', user_id: 'user-id', used_at: null, expires_at: new Date(now + 60000) };
  const cases = [
    [null, 400, 'INVALID_RESET_TOKEN', 'Password reset link is invalid; request a new link'],
    [{ ...token, used_at: new Date(now) }, 409, 'RESET_TOKEN_USED', 'Password reset link has already been used; request a new link'],
    [{ ...token, expires_at: new Date(now - 60000) }, 410, 'RESET_TOKEN_EXPIRED', 'Password reset link has expired; request a new link'],
  ] as const;
  for (const [reset, status, code, message] of cases) {
    const auth = service({ findResetToken: async () => reset });
    await assert.rejects(auth.resetPassword('token', { token: 'token', newPassword: 'StrongPassword123' }), expectError(status, code, message));
  }
});

test('refresh repository classifies account and token state before any writes', async () => {
  const now = Date.now();
  const active = { used_at: null, revoked_at: null, expires_at: new Date(now + 60000),
    family_expires_at: new Date(now + 120000), users: { status: 'ACTIVE' } };
  const cases = [
    [{ ...active, users: { status: 'LOCKED' } }, 'locked'],
    [{ ...active, users: { status: 'INACTIVE' } }, 'inactive'],
    [{ ...active, revoked_at: new Date(now) }, 'revoked'],
    [{ ...active, family_expires_at: new Date(now - 60000) }, 'session_expired'],
    [{ ...active, expires_at: new Date(now - 60000) }, 'expired'],
  ] as const;
  for (const [row, expected] of cases) {
    const tx = { refresh_tokens: { findUnique: async () => row } };
    const repository = new AuthRepository({ $transaction: async (callback: (client: typeof tx) => unknown) => callback(tx) } as unknown as PrismaService);
    const result = await repository.rotateRefreshToken({ currentHash: 'hash', newHash: 'next', newId: 'id', expiresAt: new Date(now + 60000) });
    assert.equal(result.status, expected);
  }
});
