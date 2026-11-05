import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { authError } from './auth.errors.js';
import { ACCESS_TOKEN_LIFETIME_SECONDS } from './auth.constants.js';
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

function isTokenPayload(value: object): value is TokenPayload {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const payload = value as Partial<TokenPayload>;

  return (
    typeof payload.sub === 'string' &&
    typeof payload.username === 'string' &&
    typeof payload.role === 'string' &&
    typeof payload.sid === 'string' &&
    typeof payload.jti === 'string' &&
    typeof payload.iat === 'number' &&
    typeof payload.exp === 'number' &&
    Number.isSafeInteger(payload.iat) &&
    Number.isSafeInteger(payload.exp) &&
    payload.exp > payload.iat &&
    payload.iat >= 0
  );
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
      exp: now + ACCESS_TOKEN_LIFETIME_SECONDS,
    });
    const signature = this.signature(`${header}.${payload}`);

    return `${header}.${payload}.${signature}`;
  }

  verifyOrThrow(token: string): AuthenticatedUser {
    const parts = token.split('.');
    const [header, payload, signature] = parts;

    if (
      token.length > 4096 ||
      parts.length !== 3 ||
      !header ||
      !payload ||
      !signature ||
      !parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))
    ) {
      throw authError('INVALID_ACCESS_TOKEN');
    }

    const expected = Buffer.from(this.signature(`${header}.${payload}`));
    const supplied = Buffer.from(signature);

    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
      throw authError('INVALID_ACCESS_TOKEN');
    }

    let decoded: TokenPayload;

    try {
      const metadata = JSON.parse(Buffer.from(header, 'base64url').toString('utf8'));
      const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as object;

      if (
        !metadata ||
        metadata.alg !== 'HS256' ||
        metadata.typ !== 'JWT' ||
        !isTokenPayload(value)
      ) {
        throw new Error('Invalid token claims');
      }

      decoded = value;
    } catch {
      throw authError('INVALID_ACCESS_TOKEN');
    }

    const now = Math.floor(Date.now() / 1000);

    if (decoded.iat > now) {
      throw authError('INVALID_ACCESS_TOKEN');
    }

    if (decoded.exp <= now) {
      throw authError('ACCESS_TOKEN_EXPIRED');
    }

    return {
      id: decoded.sub,
      username: decoded.username,
      role: decoded.role,
      sessionId: decoded.sid,
      accessTokenId: decoded.jti,
    };
  }

  private signature(content: string): string {
    return createHmac('sha256', this.secret).update(content).digest('base64url');
  }
}
