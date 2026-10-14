import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import type { AuthenticatedRequest } from '../common/identity.types.js';
import { identityError } from '../common/identity.errors.js';
import { AuthRepository } from './auth.repository.js';
import { TokenService } from './token.service.js';

interface RequestWithHeaders extends Partial<AuthenticatedRequest> {
  headers: { authorization?: string };
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly tokens: TokenService, private readonly repository: AuthRepository) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithHeaders>();
    const authorization = request.headers.authorization;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    const payload = token ? this.tokens.verify(token) : null;
    if (!payload) throw identityError(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Invalid or expired access token');

    const session = await this.repository.findSessionForAccess(payload.sessionId);
    const user = session?.users;
    if (!session || session.revoked_at || session.access_token_jti !== payload.accessTokenId
      || !user || user.id !== payload.id || user.status !== 'ACTIVE') {
      throw identityError(HttpStatus.UNAUTHORIZED, 'ACCOUNT_UNAVAILABLE', 'Account is not active');
    }
    request.user = {
      id: user.id,
      username: user.username,
      role: user.roles.name,
      sessionId: payload.sessionId,
      accessTokenId: payload.accessTokenId,
    };
    return true;
  }
}
