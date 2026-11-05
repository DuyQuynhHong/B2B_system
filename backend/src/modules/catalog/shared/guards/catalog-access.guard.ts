import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { API_MESSAGES } from '../../../../common/api-messages.js';
import { Reflector } from '@nestjs/core';
import { forbidden, unauthorized } from '../../../../common/http-errors.js';
import { user_role, user_status } from '../../../../../generated/prisma/enums.js';
import type { CatalogPrincipal } from '../interfaces/catalog-principal.interface.js';

const CATALOG_ROLES = Symbol('catalog.roles');
const validRoles = new Set<string>(Object.values(user_role));

export const CatalogRoles = (...roles: user_role[]) => SetMetadata(CATALOG_ROLES, roles);

@Injectable()
export class CatalogAccessGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // Identity must verify the access token and load the current user before
    // assigning request.user. Until then, these routes fail closed.
    const principal = context
      .switchToHttp()
      .getRequest<{ user?: Partial<CatalogPrincipal> }>().user;

    if (
      !principal ||
      typeof principal.id !== 'string' ||
      !validRoles.has(principal.role ?? '') ||
      principal.status !== user_status.ACTIVE
    ) {
      throw unauthorized('AUTH_REQUIRED', API_MESSAGES.AUTH_REQUIRED);
    }

    const allowed = this.reflector.getAllAndOverride<user_role[]>(CATALOG_ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (allowed && !allowed.includes(principal.role as user_role)) {
      throw forbidden('FORBIDDEN', API_MESSAGES.FORBIDDEN);
    }

    return true;
  }
}
