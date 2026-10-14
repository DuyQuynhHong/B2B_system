import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import { userSelect } from '../common/identity.mapper.js';

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserForLogin(username: string) {
    return this.prisma.users.findUnique({
      where: { username }, select: { ...userSelect, password_hash: true },
    });
  }

  findUserById(id: string) {
    return this.prisma.users.findUnique({ where: { id }, select: userSelect });
  }

  findPasswordHash(userId: string): Promise<{ password_hash: string } | null> {
    return this.prisma.users.findUnique({ where: { id: userId }, select: { password_hash: true } });
  }

  createSession(data: {
    id: string;
    userId: string;
    refreshTokenHash: string;
    accessTokenId: string;
    refreshExpiresAt: Date;
  }) {
    return this.prisma.auth_sessions.create({
      data: {
        id: data.id,
        user_id: data.userId,
        refresh_token_hash: data.refreshTokenHash,
        access_token_jti: data.accessTokenId,
        refresh_expires_at: data.refreshExpiresAt,
      },
    });
  }

  findSessionForAccess(sessionId: string) {
    return this.prisma.auth_sessions.findUnique({
      where: { id: sessionId },
      select: {
        access_token_jti: true,
        revoked_at: true,
        users: { select: { id: true, username: true, status: true, roles: { select: { name: true } } } },
      },
    });
  }

  async changePasswordAndRevokeSessions(userId: string, passwordHash: string): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await transaction.users.update({ where: { id: userId }, data: { password_hash: passwordHash } });
      await transaction.auth_sessions.updateMany({
        where: { user_id: userId, revoked_at: null }, data: { revoked_at: new Date() },
      });
    });
  }

  revokeSession(data: {
    sessionId: string;
    userId: string;
    accessTokenId: string;
    refreshTokenHash: string;
  }) {
    return this.prisma.auth_sessions.updateMany({
      where: {
        id: data.sessionId,
        user_id: data.userId,
        access_token_jti: data.accessTokenId,
        refresh_token_hash: data.refreshTokenHash,
        revoked_at: null,
      },
      data: { revoked_at: new Date() },
    });
  }

  findSessionByRefreshHash(refreshTokenHash: string) {
    return this.prisma.auth_sessions.findUnique({
      where: { refresh_token_hash: refreshTokenHash },
      select: {
        id: true,
        user_id: true,
        revoked_at: true,
        refresh_expires_at: true,
        users: { select: userSelect },
      },
    });
  }

  rotateSession(data: {
    sessionId: string;
    currentRefreshHash: string;
    newRefreshHash: string;
    accessTokenId: string;
    refreshExpiresAt: Date;
  }) {
    return this.prisma.auth_sessions.updateMany({
      where: { id: data.sessionId, refresh_token_hash: data.currentRefreshHash, revoked_at: null },
      data: {
        refresh_token_hash: data.newRefreshHash,
        access_token_jti: data.accessTokenId,
        refresh_expires_at: data.refreshExpiresAt,
      },
    });
  }

  findActiveUserByEmail(email: string) {
    return this.prisma.users.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, status: 'ACTIVE' },
      select: { id: true, email: true },
    });
  }

  createResetToken(userId: string, resetTokenHash: string, expiresAt: Date) {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.password_reset_tokens.updateMany({
        where: { user_id: userId, used_at: null }, data: { used_at: new Date() },
      });
      return transaction.password_reset_tokens.create({
        data: { user_id: userId, token_hash: resetTokenHash, expires_at: expiresAt },
        select: { id: true },
      });
    });
  }

  deleteResetToken(id: string) {
    return this.prisma.password_reset_tokens.delete({ where: { id } });
  }

  findResetToken(resetTokenHash: string) {
    return this.prisma.password_reset_tokens.findUnique({
      where: { token_hash: resetTokenHash },
      select: { id: true, user_id: true, expires_at: true, used_at: true },
    });
  }

  async resetPasswordAndRevokeSessions(data: {
    resetId: string;
    userId: string;
    passwordHash: string;
  }): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const consumed = await transaction.password_reset_tokens.updateMany({
        where: { id: data.resetId, used_at: null, expires_at: { gt: new Date() } },
        data: { used_at: new Date() },
      });
      if (consumed.count !== 1) return false;
      await transaction.users.update({
        where: { id: data.userId }, data: { password_hash: data.passwordHash },
      });
      await transaction.auth_sessions.updateMany({
        where: { user_id: data.userId, revoked_at: null }, data: { revoked_at: new Date() },
      });
      return true;
    });
  }
}
