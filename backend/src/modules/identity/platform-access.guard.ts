import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { PLATFORM_ONLY } from '../../common/auth.decorators.js';
import { forbidden } from '../../common/http-errors.js';
import type { AuthRequest } from './auth.types.js';

@Injectable()
export class PlatformAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
  ) {}

  canActivate(context: ExecutionContext) {
    const required = this.reflector.getAllAndOverride<boolean>(PLATFORM_ONLY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required) {
      return true;
    }

    const principal = context.switchToHttp().getRequest<AuthRequest>().principal;
    const allowed = (this.config.get<string>('PLATFORM_ADMIN_USER_IDS') ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);

    if (!principal || !allowed.includes(principal.userId)) {
      throw forbidden('PLATFORM_ADMIN_REQUIRED', 'This action requires a platform administrator');
    }

    return true;
  }
}
