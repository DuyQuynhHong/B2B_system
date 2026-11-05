import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { isPrismaError, prismaErrorConstraint } from '../../../common/prisma-errors.js';
import { userError } from './users.errors.js';
import { PaginatedResult, paginate } from '../../../common/paginated-result.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PasswordService } from '../auth/password.service.js';
import type { AuthenticatedUser } from '../common/identity.types.js';
import type { UserResponse } from './interfaces/user-response.interface.js';
import { toUserResponse, userSelect } from './user.mapper.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type { ListUsersQueryDto } from './dto/list-users-query.dto.js';
import type { UpdateUserStatusDto } from './dto/update-user-status.dto.js';
import type { UpdateUserDto } from './dto/update-user.dto.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
  ) {}

  async findAll(query: ListUsersQueryDto): Promise<PaginatedResult<UserResponse>> {
    const keyword = query.keyword?.trim();
    const where: Prisma.usersWhereInput = {
      role: query.role,
      status: query.status,
      ...(keyword
        ? {
            OR: [
              { username: { contains: keyword, mode: 'insensitive' } },
              { full_name: { contains: keyword, mode: 'insensitive' } },
              { email: { contains: keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.users.findMany({
        where,
        select: userSelect,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.users.count({ where }),
    ]);

    return paginate(rows.map(toUserResponse), total, query.page, query.limit);
  }

  async findOne(id: string): Promise<UserResponse> {
    const user = await this.prisma.users.findUnique({ where: { id }, select: userSelect });

    if (!user) {
      throw userError('USER_NOT_FOUND');
    }

    return toUserResponse(user);
  }

  async create(dto: CreateUserDto): Promise<UserResponse> {
    await this.assertUnique(dto.username, dto.email, dto.phone ?? null);
    const passwordHash = await this.passwords.hash(dto.password);

    try {
      const user = await this.prisma.users.create({
        data: {
          username: dto.username,
          password_hash: passwordHash,
          full_name: dto.fullName,
          email: dto.email.toLowerCase(),
          phone: dto.phone || null,
          role: dto.role,
        },
        select: userSelect,
      });

      return toUserResponse(user);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  async update(id: string, dto: UpdateUserDto): Promise<UserResponse> {
    await this.findOne(id);
    await this.assertUnique(undefined, dto.email, dto.phone, id);

    try {
      const user = await this.prisma.users.update({
        where: { id },
        data: {
          full_name: dto.fullName,
          email: dto.email?.toLowerCase(),
          phone: dto.phone === '' ? null : dto.phone,
          role: dto.role,
        },
        select: userSelect,
      });

      return toUserResponse(user);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  async updateStatus(
    id: string,
    dto: UpdateUserStatusDto,
    actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    if (id.toLowerCase() === actor.id.toLowerCase() && dto.status !== 'ACTIVE') {
      throw userError('CANNOT_DISABLE_SELF');
    }

    await this.findOne(id);

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.users.update({
          where: { id },
          data: { status: dto.status },
          select: userSelect,
        });

        if (dto.status !== 'ACTIVE') {
          await tx.refresh_tokens.updateMany({
            where: { user_id: id, revoked_at: null },
            data: { revoked_at: new Date() },
          });
        }

        return updated;
      });

      return toUserResponse(user);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  private async assertUnique(
    username?: string,
    email?: string,
    phone?: string | null,
    excludedId?: string,
  ): Promise<void> {
    const checks: Prisma.usersWhereInput[] = [];

    if (username) {
      checks.push({ username: { equals: username, mode: 'insensitive' } });
    }

    if (email) {
      checks.push({ email: { equals: email, mode: 'insensitive' } });
    }

    if (phone) {
      checks.push({ phone });
    }

    if (checks.length === 0) {
      return;
    }

    const duplicate = await this.prisma.users.findFirst({
      where: { OR: checks, ...(excludedId ? { id: { not: excludedId } } : {}) },
      select: { username: true, email: true, phone: true },
    });

    if (!duplicate) {
      return;
    }

    const code =
      username && duplicate.username.toLowerCase() === username.toLowerCase()
        ? 'USERNAME_EXISTS'
        : email && duplicate.email.toLowerCase() === email.toLowerCase()
          ? 'EMAIL_EXISTS'
          : 'PHONE_EXISTS';

    throw userError(code);
  }

  private rethrowWriteError(error: unknown): never {
    if (isPrismaError(error)) {
      if (error.code === 'P2025') {
        throw userError('USER_NOT_FOUND');
      }

      if (error.code === 'P2002') {
        const target = prismaErrorConstraint(error);
        const code = target.includes('username')
          ? 'USERNAME_EXISTS'
          : target.includes('email')
            ? 'EMAIL_EXISTS'
            : target.includes('phone')
              ? 'PHONE_EXISTS'
              : 'USER_IDENTITY_EXISTS';

        throw userError(code);
      }
    }

    throw error;
  }
}
