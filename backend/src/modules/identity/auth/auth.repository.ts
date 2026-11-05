import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import { userSelect } from '../users/user.mapper.js';

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserForLogin(username: string) {
    return this.prisma.users.findUnique({
      where: { username },
      select: { ...userSelect, password_hash: true },
    });
  }

  findUserById(id: string) {
    return this.prisma.users.findUnique({ where: { id }, select: userSelect });
  }

  findPasswordHash(userId: string): Promise<{ password_hash: string } | null> {
    return this.prisma.users.findUnique({ where: { id: userId }, select: { password_hash: true } });
  }

  createRefreshToken(data: {
    id: string;
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
    familyExpiresAt: Date;
  }) {
    return this.prisma.refresh_tokens.create({
      data: {
        id: data.id,
        user_id: data.userId,
        token_hash: data.tokenHash,
        family_id: data.familyId,
        expires_at: data.expiresAt,
        family_expires_at: data.familyExpiresAt,
      },
    });
  }

  findSessionForAccess(familyId: string, userId: string) {
    return this.prisma.refresh_tokens.findFirst({
      where: {
        family_id: familyId,
        user_id: userId,
        used_at: null,
        revoked_at: null,
        expires_at: { gt: new Date() },
        family_expires_at: { gt: new Date() },
      },
      select: { users: { select: { id: true, username: true, status: true, role: true } } },
    });
  }

  async changePasswordAndRevokeSessions(userId: string, passwordHash: string): Promise<void> {
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.users.update({ where: { id: userId }, data: { password_hash: passwordHash } });
      await tx.refresh_tokens.updateMany({
        where: { user_id: userId, revoked_at: null },
        data: { revoked_at: now },
      });
    });
  }

  async revokeFamilyForToken(data: {
    familyId: string;
    userId: string;
    tokenHash: string;
  }): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const token = await tx.refresh_tokens.findUnique({
        where: { token_hash: data.tokenHash },
        select: { family_id: true, user_id: true },
      });

      if (!token || token.family_id !== data.familyId || token.user_id !== data.userId) {
        return false;
      }

      await tx.refresh_tokens.updateMany({
        where: { family_id: data.familyId, revoked_at: null },
        data: { revoked_at: new Date() },
      });

      return true;
    });
  }

  async rotateRefreshToken(data: {
    currentHash: string;
    newId: string;
    newHash: string;
    expiresAt: Date;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const current = await tx.refresh_tokens.findUnique({
        where: { token_hash: data.currentHash },
        select: {
          id: true,
          user_id: true,
          family_id: true,
          expires_at: true,
          family_expires_at: true,
          used_at: true,
          revoked_at: true,
          users: { select: userSelect },
        },
      });

      if (!current) {
        return { status: 'invalid' as const };
      }

      if (current.used_at) {
        await tx.refresh_tokens.updateMany({
          where: { family_id: current.family_id, revoked_at: null },
          data: { revoked_at: now },
        });

        return { status: 'reused' as const };
      }

      if (current.users.status === 'LOCKED') {
        return { status: 'locked' as const };
      }

      if (current.users.status !== 'ACTIVE') {
        return { status: 'inactive' as const };
      }

      if (current.revoked_at) {
        return { status: 'revoked' as const };
      }

      if (current.family_expires_at <= now) {
        return { status: 'session_expired' as const };
      }

      if (current.expires_at <= now) {
        return { status: 'expired' as const };
      }

      const consumed = await tx.refresh_tokens.updateMany({
        where: { id: current.id, used_at: null, revoked_at: null },
        data: { used_at: now },
      });

      if (consumed.count !== 1) {
        await tx.refresh_tokens.updateMany({
          where: { family_id: current.family_id, revoked_at: null },
          data: { revoked_at: now },
        });

        return { status: 'reused' as const };
      }

      const expiresAt =
        data.expiresAt < current.family_expires_at ? data.expiresAt : current.family_expires_at;
      const token = await tx.refresh_tokens.create({
        data: {
          id: data.newId,
          user_id: current.user_id,
          token_hash: data.newHash,
          family_id: current.family_id,
          expires_at: expiresAt,
          family_expires_at: current.family_expires_at,
        },
        select: { family_id: true, users: { select: userSelect } },
      });

      return { status: 'ok' as const, token };
    });
  }

  findActiveUserByEmail(email: string) {
    return this.prisma.users.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, status: 'ACTIVE' },
      select: { id: true, email: true },
    });
  }

  createResetToken(userId: string, resetTokenHash: string, expiresAt: Date) {
    return this.prisma.$transaction(async (tx) => {
      await tx.password_reset_tokens.updateMany({
        where: { user_id: userId, used_at: null },
        data: { used_at: new Date() },
      });

      return tx.password_reset_tokens.create({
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
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const consumed = await tx.password_reset_tokens.updateMany({
        where: { id: data.resetId, used_at: null, expires_at: { gt: now } },
        data: { used_at: now },
      });

      if (consumed.count !== 1) {
        return false;
      }

      await tx.users.update({
        where: { id: data.userId },
        data: { password_hash: data.passwordHash },
      });
      await tx.refresh_tokens.updateMany({
        where: { user_id: data.userId, revoked_at: null },
        data: { revoked_at: now },
      });

      return true;
    });
  }
}
