import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { AuthenticatedUser } from '../common/identity.types.js';

interface TokenPayload {
  sub: string;
  username: string;
  role: string;
  sid: string;
  jti: string;
  iat: number;
  exp: number;
}

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function isTokenPayload(value: unknown): value is TokenPayload {
  if (typeof value !== 'object' || value === null) return false;
  const payload = value as Record<string, unknown>;
  return typeof payload.sub === 'string' && typeof payload.username === 'string'
    && typeof payload.role === 'string' && typeof payload.sid === 'string'
    && typeof payload.jti === 'string' && typeof payload.iat === 'number'
    && typeof payload.exp === 'number';
}

@Injectable()
export class TokenService {
  private readonly secret: string;

  constructor(config: ConfigService) {
    this.secret = config.getOrThrow<string>('JWT_SECRET');
  }

  sign(user: AuthenticatedUser): string {
    const now = Math.floor(Date.now() / 1000);
    const header = encode({ alg: 'HS256', typ: 'JWT' });
    const payload = encode({
      sub: user.id,
      username: user.username,
      role: user.role,
      sid: user.sessionId,
      jti: user.accessTokenId,
      iat: now,
      exp: now + 15 * 60,
    });
    const signature = this.signature(`${header}.${payload}`);
    return `${header}.${payload}.${signature}`;
  }

  verify(token: string): AuthenticatedUser | null {
    const [header, payload, signature] = token.split('.');
    if (!header || !payload || !signature) return null;
    const expected = Buffer.from(this.signature(`${header}.${payload}`));
    const supplied = Buffer.from(signature);
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
    try {
      const decoded: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (!isTokenPayload(decoded) || decoded.exp <= Math.floor(Date.now() / 1000)) return null;
      return {
        id: decoded.sub,
        username: decoded.username,
        role: decoded.role,
        sessionId: decoded.sid,
        accessTokenId: decoded.jti,
      };
    } catch {
      return null;
    }
  }

  private signature(content: string): string {
    return createHmac('sha256', this.secret).update(content).digest('base64url');
  }
}
