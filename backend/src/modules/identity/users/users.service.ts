import { HttpStatus, Injectable } from '@nestjs/common';
import type { PaginatedResult } from '../../../common/api-response.interceptor.js';
import { identityError } from '../common/identity.errors.js';
import { mapUser } from '../common/identity.mapper.js';
import type { AuthenticatedUser, UserResponse } from '../common/identity.types.js';
import { PasswordService } from '../auth/password.service.js';
import type { CreateUserDto, ListUsersQueryDto, UpdateUserDto, UpdateUserStatusDto } from './dto/user.dto.js';
import { UsersRepository } from './users.repository.js';

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository, private readonly passwords: PasswordService) {}

  async findAll(query: ListUsersQueryDto): Promise<PaginatedResult<UserResponse>> {
    const { rows, total } = await this.users.findPage(query);
    return {
      data: rows.map(mapUser),
      meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
    };
  }

  async findOne(id: string): Promise<UserResponse> {
    const user = await this.users.findById(id);
    if (!user) throw identityError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'User was not found');
    return mapUser(user);
  }

  async create(dto: CreateUserDto): Promise<UserResponse> {
    await this.assertRoleExists(dto.roleId);
    await this.assertUnique(dto.username, dto.email, dto.phone ?? null);
    return mapUser(await this.users.create(dto, await this.passwords.hash(dto.password)));
  }

  async update(id: string, dto: UpdateUserDto): Promise<UserResponse> {
    if (!(await this.users.findById(id))) {
      throw identityError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'User was not found');
    }
    if (dto.roleId) await this.assertRoleExists(dto.roleId);
    await this.assertUnique(undefined, dto.email, dto.phone, id);
    return mapUser(await this.users.update(id, dto));
  }

  async updateStatus(id: string, dto: UpdateUserStatusDto, actor: AuthenticatedUser): Promise<UserResponse> {
    if (id === actor.id && dto.status !== 'ACTIVE') {
      throw identityError(HttpStatus.BAD_REQUEST, 'CANNOT_DISABLE_SELF', 'You cannot disable your own account');
    }
    await this.findOne(id);
    return mapUser(await this.users.updateStatus(id, dto));
  }

  private async assertRoleExists(roleId: string): Promise<void> {
    if (!(await this.users.roleExists(roleId))) {
      throw identityError(HttpStatus.BAD_REQUEST, 'ROLE_NOT_FOUND', 'Role was not found');
    }
  }

  private async assertUnique(
    username?: string, email?: string, phone?: string | null, excludedId?: string,
  ): Promise<void> {
    const duplicate = await this.users.findDuplicate(username, email, phone, excludedId);
    if (!duplicate) return;
    const code = username && duplicate.username === username
      ? 'USERNAME_EXISTS'
      : email && duplicate.email.toLowerCase() === email.toLowerCase()
        ? 'EMAIL_EXISTS' : 'PHONE_EXISTS';
    throw identityError(HttpStatus.CONFLICT, code, 'User identity field already exists');
  }
}
