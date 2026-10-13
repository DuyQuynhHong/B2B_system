import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import type { AuthenticatedRequest } from './identity.types.js';
import { identityError } from './identity.errors.js';
import { TokenService } from './token.service.js';

interface RequestWithHeaders extends Partial<AuthenticatedRequest> {
  headers: { authorization?: string };
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly tokens: TokenService, private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithHeaders>();
    const authorization = request.headers.authorization;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    const payload = token ? this.tokens.verify(token) : null;
    if (!payload) throw identityError(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Invalid or expired access token');

    const user = await this.prisma.users.findUnique({
      where: { id: payload.id },
      select: { id: true, username: true, status: true, roles: { select: { name: true } } },
    });
    if (!user || user.status !== 'ACTIVE') {
      throw identityError(HttpStatus.UNAUTHORIZED, 'ACCOUNT_UNAVAILABLE', 'Account is not active');
    }
    request.user = { id: user.id, username: user.username, role: user.roles.name };
    return true;
  }
}
