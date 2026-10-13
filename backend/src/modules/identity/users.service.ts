import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { PaginatedResult } from '../../common/api-response.interceptor.js';
import type { CreateUserDto, ListUsersQueryDto, UpdateUserDto, UpdateUserStatusDto } from './dto/user.dto.js';
import { identityError } from './identity.errors.js';
import { mapUser, userSelect } from './identity.mapper.js';
import type { AuthenticatedUser, UserResponse } from './identity.types.js';
import { PasswordService } from './password.service.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService, private readonly passwords: PasswordService) { }

  async findAll(query: ListUsersQueryDto): Promise<PaginatedResult<UserResponse>> {
    const keyword = query.keyword?.trim();
    const where: Prisma.usersWhereInput = {
      role_id: query.roleId,
      status: query.status,
      ...(keyword ? {
        OR: [
          { username: { contains: keyword, mode: 'insensitive' } },
          { full_name: { contains: keyword, mode: 'insensitive' } },
          { email: { contains: keyword, mode: 'insensitive' } },
        ]
      } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.users.findMany({
        where, select: userSelect, orderBy: { created_at: 'desc' },
        skip: (query.page - 1) * query.limit, take: query.limit,
      }),
      this.prisma.users.count({ where }),
    ]);
    return {
      data: rows.map(mapUser),
      meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
    };
  }

  async findOne(id: string): Promise<UserResponse> {
    const user = await this.prisma.users.findUnique({ where: { id }, select: userSelect });
    if (!user) throw identityError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'User was not found');
    return mapUser(user);
  }

  async create(dto: CreateUserDto): Promise<UserResponse> {
    await this.assertRoleExists(dto.roleId);
    await this.assertUnique(dto.username, dto.email, dto.phone ?? null);
    const user = await this.prisma.users.create({
      data: {
        username: dto.username,
        password_hash: await this.passwords.hash(dto.password),
        full_name: dto.fullName,
        email: dto.email.toLowerCase(),
        phone: dto.phone || null,
        role_id: dto.roleId,
      },
      select: userSelect,
    });
    return mapUser(user);
  }

  async update(id: string, dto: UpdateUserDto): Promise<UserResponse> {
    const current = await this.prisma.users.findUnique({ where: { id }, select: { id: true } });
    if (!current) throw identityError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'User was not found');
    if (dto.roleId) await this.assertRoleExists(dto.roleId);
    await this.assertUnique(undefined, dto.email, dto.phone, id);
    return mapUser(await this.prisma.users.update({
      where: { id },
      data: {
        full_name: dto.fullName,
        email: dto.email?.toLowerCase(),
        phone: dto.phone === '' ? null : dto.phone,
        role_id: dto.roleId,
      },
      select: userSelect,
    }));
  }

  async updateStatus(
    id: string, dto: UpdateUserStatusDto, actor: AuthenticatedUser,
  ): Promise<UserResponse> {
    if (id === actor.id && dto.status !== 'ACTIVE') {
      throw identityError(HttpStatus.BAD_REQUEST, 'CANNOT_DISABLE_SELF', 'You cannot disable your own account');
    }
    await this.findOne(id);
    return mapUser(await this.prisma.users.update({
      where: { id }, data: { status: dto.status }, select: userSelect,
    }));
  }

  private async assertRoleExists(roleId: string): Promise<void> {
    if (!(await this.prisma.roles.findUnique({ where: { id: roleId }, select: { id: true } }))) {
      throw identityError(HttpStatus.BAD_REQUEST, 'ROLE_NOT_FOUND', 'Role was not found');
    }
  }

  private async assertUnique(
    username?: string, email?: string, phone?: string | null, excludedId?: string,
  ): Promise<void> {
    const checks: Prisma.usersWhereInput[] = [];
    if (username) checks.push({ username: { equals: username } });
    if (email) checks.push({ email: { equals: email, mode: 'insensitive' } });
    if (phone) checks.push({ phone });
    if (checks.length === 0) return;
    const duplicate = await this.prisma.users.findFirst({
      where: { OR: checks, ...(excludedId ? { id: { not: excludedId } } : {}) },
      select: { username: true, email: true, phone: true },
    });
    if (!duplicate) return;
    const code = username && duplicate.username.toLowerCase() === username.toLowerCase()
      ? 'USERNAME_EXISTS'
      : email && duplicate.email.toLowerCase() === email.toLowerCase()
        ? 'EMAIL_EXISTS' : 'PHONE_EXISTS';
    throw identityError(HttpStatus.CONFLICT, code, 'User identity field already exists');
  }
}
