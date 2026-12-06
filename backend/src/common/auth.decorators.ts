import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { AuthPrincipal } from '../modules/identity/auth.types.js';
import type { PermissionCode } from './authorization/permissions.js';

export const PUBLIC_ROUTE = 'identity.public';

export const REQUIRED_PERMISSIONS = 'identity.permissions';

export const ANY_REQUIRED_PERMISSION = 'identity.any-permission';

export const AUTH_RATE_LIMIT = 'identity.rate-limit';

export const PLATFORM_ONLY = 'identity.platform-only';

export const RequirePlatformAdmin = () => SetMetadata(PLATFORM_ONLY, true);

export const Public = () => SetMetadata(PUBLIC_ROUTE, true);

export const RequirePermissions = (...permissions: PermissionCode[]) =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);

export const RequireAnyPermission = (...permissions: PermissionCode[]) =>
  SetMetadata(ANY_REQUIRED_PERMISSION, permissions);

export const AuthRateLimit = (
  action:
    'register' | 'login' | 'otpSend' | 'otpVerify' | 'refresh' | 'forgot' | 'reset' | 'change',
) => SetMetadata(AUTH_RATE_LIMIT, action);

export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthPrincipal =>
    context.switchToHttp().getRequest<{ principal: AuthPrincipal }>().principal,
);
