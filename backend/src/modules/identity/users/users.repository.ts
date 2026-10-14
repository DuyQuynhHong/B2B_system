import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { userSelect } from '../common/identity.mapper.js';
import type { CreateUserDto, ListUsersQueryDto, UpdateUserDto, UpdateUserStatusDto } from './dto/user.dto.js';

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPage(query: ListUsersQueryDto) {
    const keyword = query.keyword?.trim();
    const where: Prisma.usersWhereInput = {
      role: query.role,
      status: query.status,
      ...(keyword ? { OR: [
        { username: { contains: keyword, mode: 'insensitive' } },
        { full_name: { contains: keyword, mode: 'insensitive' } },
        { email: { contains: keyword, mode: 'insensitive' } },
      ] } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.users.findMany({
        where,
        select: userSelect,
        orderBy: { created_at: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.users.count({ where }),
    ]);
    return { rows, total };
  }

  findById(id: string) {
    return this.prisma.users.findUnique({ where: { id }, select: userSelect });
  }

  findDuplicate(username?: string, email?: string, phone?: string | null, excludedId?: string) {
    const checks: Prisma.usersWhereInput[] = [];
    if (username) checks.push({ username: { equals: username } });
    if (email) checks.push({ email: { equals: email, mode: 'insensitive' } });
    if (phone) checks.push({ phone });
    if (checks.length === 0) return Promise.resolve(null);
    return this.prisma.users.findFirst({
      where: { OR: checks, ...(excludedId ? { id: { not: excludedId } } : {}) },
      select: { username: true, email: true, phone: true },
    });
  }

  create(dto: CreateUserDto, passwordHash: string) {
    return this.prisma.users.create({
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
  }

  update(id: string, dto: UpdateUserDto) {
    return this.prisma.users.update({
      where: { id },
      data: {
        full_name: dto.fullName,
        email: dto.email?.toLowerCase(),
        phone: dto.phone === '' ? null : dto.phone,
        role: dto.role,
      },
      select: userSelect,
    });
  }

  updateStatus(id: string, dto: UpdateUserStatusDto) {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.users.update({
        where: { id }, data: { status: dto.status }, select: userSelect,
      });
      if (dto.status !== 'ACTIVE') {
        await tx.refresh_tokens.updateMany({
          where: { user_id: id, revoked_at: null }, data: { revoked_at: new Date() },
        });
      }
      return user;
    });
  }
}
