import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import type { ChangePasswordDto, LoginDto } from './dto/auth.dto.js';
import { identityError } from './identity.errors.js';
import { mapUser, userSelect } from './identity.mapper.js';
import type { AuthenticatedUser, UserResponse } from './identity.types.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
  ) {}

  async login(dto: LoginDto): Promise<{ accessToken: string; user: UserResponse }> {
    const user = await this.prisma.users.findUnique({
      where: { username: dto.username },
      select: { ...userSelect, password_hash: true },
    });
    const valid = user ? await this.passwords.verify(dto.password, user.password_hash) : false;
    if (!user || !valid) {
      throw identityError(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Username or password is incorrect');
    }
    if (user.status !== 'ACTIVE') {
      throw identityError(HttpStatus.FORBIDDEN, 'ACCOUNT_UNAVAILABLE', 'Account is not active');
    }
    const response = mapUser(user);
    return {
      accessToken: this.tokens.sign({ id: user.id, username: user.username, role: user.roles.name }),
      user: response,
    };
  }

  async me(actor: AuthenticatedUser): Promise<UserResponse> {
    const user = await this.prisma.users.findUnique({ where: { id: actor.id }, select: userSelect });
    if (!user) throw identityError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'User was not found');
    return mapUser(user);
  }

  async changePassword(actor: AuthenticatedUser, dto: ChangePasswordDto): Promise<{ message: string }> {
    const user = await this.prisma.users.findUnique({
      where: { id: actor.id }, select: { password_hash: true },
    });
    if (!user || !(await this.passwords.verify(dto.currentPassword, user.password_hash))) {
      throw identityError(HttpStatus.BAD_REQUEST, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw identityError(HttpStatus.BAD_REQUEST, 'PASSWORD_UNCHANGED', 'New password must be different');
    }
    await this.prisma.users.update({
      where: { id: actor.id }, data: { password_hash: await this.passwords.hash(dto.newPassword) },
    });
    return { message: 'Password changed successfully' };
  }
}
