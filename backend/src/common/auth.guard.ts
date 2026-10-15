import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.ts';
import type { AuthenticatedRequest } from '../modules/identity/common/identity.types.ts';
import { identityError } from '../modules/identity/common/identity.errors.ts';
import { TokenService } from '../modules/identity/auth/token.service.ts';

interface RequestWithHeaders extends Partial<AuthenticatedRequest> {
  headers: { authorization?: string };
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly tokens: TokenService, private readonly prisma: PrismaService) { }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithHeaders>();
    const authorization = request.headers.authorization;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    const payload = token ? this.tokens.verify(token) : null;
    if (!payload) throw identityError(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Invalid or expired access token');

    const session = await this.prisma.refresh_tokens.findFirst({
      where: { family_id: payload.sessionId, revoked_at: null, family_expires_at: { gt: new Date() } },
      select: { users: { select: { id: true, username: true, status: true, role: true } } },
    });
    const user = session?.users;
    if (!session || !user || user.id !== payload.id || user.status !== 'ACTIVE') {
      throw identityError(HttpStatus.UNAUTHORIZED, 'ACCOUNT_UNAVAILABLE', 'Account is not active');
    }
    request.user = {
      id: user.id,
      username: user.username,
      role: user.role,
      sessionId: payload.sessionId,
      accessTokenId: payload.accessTokenId,
    };
    return true;
  }
}
