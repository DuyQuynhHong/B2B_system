import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { AuthPrincipal } from '../modules/identity/auth.types.js';

export const PUBLIC_ROUTE = 'identity.public';

export const REQUIRED_PERMISSIONS = 'identity.permissions';

export const AUTH_RATE_LIMIT = 'identity.rate-limit';

export const Public = () => SetMetadata(PUBLIC_ROUTE, true);

export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);

export const AuthRateLimit = (
  action: 'register' | 'login' | 'refresh' | 'forgot' | 'reset' | 'change',
) => SetMetadata(AUTH_RATE_LIMIT, action);

export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthPrincipal =>
    context.switchToHttp().getRequest<{ principal: AuthPrincipal }>().principal,
);
