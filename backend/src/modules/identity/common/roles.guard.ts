import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../auth/auth.decorators.js';
import { identityError } from './identity.errors.js';
import type { AuthenticatedRequest } from './identity.types.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(), context.getClass(),
    ]) ?? [];
    if (required.length === 0) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!required.includes(request.user.role)) {
      throw identityError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'You do not have permission to perform this action');
    }
    return true;
  }
}
