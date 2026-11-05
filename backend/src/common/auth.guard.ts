import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AuthRepository } from '../modules/identity/auth/auth.repository.js';
import type { AuthenticatedRequest } from '../modules/identity/common/identity.types.js';
import { TokenService } from '../modules/identity/auth/token.service.js';
import { authError } from '../modules/identity/auth/auth.errors.js';

interface RequestWithHeaders extends Partial<AuthenticatedRequest> {
  headers: { authorization?: string };
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly tokens: TokenService,
    private readonly repository: AuthRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithHeaders>();
    const authorization = request.headers.authorization;

    if (!authorization) {
      throw authError('AUTH_REQUIRED');
    }

    const token = /^Bearer ([^\s]+)$/i.exec(authorization)?.[1];

    if (!token) {
      throw authError('INVALID_ACCESS_TOKEN');
    }

    const payload = this.tokens.verifyOrThrow(token);
    const session = await this.repository.findSessionForAccess(payload.sessionId, payload.id);

    if (!session) {
      throw authError('SESSION_UNAVAILABLE');
    }

    const user = session.users;

    if (user.status === 'LOCKED') {
      throw authError('ACCOUNT_LOCKED');
    }

    if (user.status !== 'ACTIVE') {
      throw authError('ACCOUNT_INACTIVE');
    }

    request.user = {
      ...user,
      sessionId: payload.sessionId,
      accessTokenId: payload.accessTokenId,
    };

    return true;
  }
}
