import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { forbidden, unauthorized } from '../../../common/http-errors.js';
import { API_MESSAGES } from '../../../common/api-messages.js';
import { ROLES_KEY } from '../auth/auth.decorators.js';
import type { AuthenticatedRequest } from './identity.types.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required =
      this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    if (required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    if (!request.user) {
      throw unauthorized('AUTH_REQUIRED', API_MESSAGES.AUTH_REQUIRED);
    }

    if (!required.includes(request.user.role)) {
      throw forbidden('FORBIDDEN', API_MESSAGES.FORBIDDEN);
    }

    return true;
  }
}
