import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ANY_REQUIRED_PERMISSION,
  PUBLIC_ROUTE,
  REQUIRED_PERMISSIONS,
} from '../../common/auth.decorators.js';
import { forbidden, unauthorized } from '../../common/http-errors.js';
import type { AuthRequest } from './auth.types.js';
import { SessionService } from './session.service.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const targets = [context.getHandler(), context.getClass()];

    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(request.headers.authorization ?? '');

    if (!match) {
      throw unauthorized('AUTH_REQUIRED', 'Sign in to access this resource');
    }

    const principal = await this.sessions.authenticate(match[1]!);
    const required = this.reflector.getAllAndMerge<string[]>(REQUIRED_PERMISSIONS, targets) ?? [];
    const anyRequired = this.reflector.getAllAndOverride<string[]>(
      ANY_REQUIRED_PERMISSION,
      targets,
    );

    if (
      !required.every((permission) => principal.permissions.includes(permission)) ||
      (anyRequired && !anyRequired.some((permission) => principal.permissions.includes(permission)))
    ) {
      throw forbidden('PERMISSION_DENIED', 'You do not have permission to perform this action');
    }

    request.principal = principal;

    return true;
  }
}
