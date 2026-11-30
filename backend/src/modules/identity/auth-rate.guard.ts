import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AUTH_RATE_LIMIT } from '../../common/auth.decorators.js';
import { httpError } from '../../common/http-errors.js';
import type { AuthRequest } from './auth.types.js';

const POLICIES = {
  register: { limit: 5, window: 60 * 60 * 1000 },
  login: { limit: 30, window: 15 * 60 * 1000 },
  otpSend: { limit: 10, window: 15 * 60 * 1000 },
  otpVerify: { limit: 30, window: 15 * 60 * 1000 },
  refresh: { limit: 120, window: 15 * 60 * 1000 },
  forgot: { limit: 5, window: 60 * 60 * 1000 },
  reset: { limit: 10, window: 15 * 60 * 1000 },
  change: { limit: 10, window: 15 * 60 * 1000 },
};

@Injectable()
export class AuthRateGuard implements CanActivate {
  private readonly buckets = new Map<string, { count: number; endsAt: number }>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const action = this.reflector.getAllAndOverride<keyof typeof POLICIES>(AUTH_RATE_LIMIT, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!action) {
      return true;
    }

    const now = Date.now();

    for (const [key, bucket] of this.buckets) {
      if (bucket.endsAt <= now) {
        this.buckets.delete(key);
      }
    }

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const key = `${action}:${request.ip ?? 'unknown'}`;
    const policy = POLICIES[action];
    const bucket = this.buckets.get(key);

    if ((bucket && bucket.count >= policy.limit) || (!bucket && this.buckets.size >= 10000)) {
      throw httpError(
        HttpStatus.TOO_MANY_REQUESTS,
        'AUTH_RATE_LIMITED',
        'Too many attempts; try again later',
      );
    }

    this.buckets.set(key, {
      count: (bucket?.count ?? 0) + 1,
      endsAt: bucket?.endsAt ?? now + policy.window,
    });

    return true;
  }
}
