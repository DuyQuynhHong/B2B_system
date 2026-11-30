import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPublicKey, verify, type JsonWebKey } from 'node:crypto';
import { serviceUnavailable, unauthorized } from '../../common/http-errors.js';

interface GoogleKey extends JsonWebKey {
  kid: string;
}

@Injectable()
export class GoogleIdentity {
  private certificates?: { keys: GoogleKey[]; expiresAt: number };

  constructor(private readonly config: ConfigService) {}

  async gmail(credential: string) {
    const audience = this.config.get<string>('GOOGLE_CLIENT_ID');

    if (!audience) {
      throw serviceUnavailable('GOOGLE_LOGIN_UNAVAILABLE', 'Đăng nhập Google chưa được cấu hình.');
    }

    try {
      const [header, payload, signature] = credential.split('.');
      const metadata = JSON.parse(Buffer.from(header!, 'base64url').toString('utf8'));
      const claims = JSON.parse(Buffer.from(payload!, 'base64url').toString('utf8'));
      const now = Math.floor(Date.now() / 1000);

      if (
        metadata.alg === 'RS256' &&
        typeof metadata.kid === 'string' &&
        claims.aud === audience &&
        ['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) &&
        typeof claims.exp === 'number' &&
        claims.exp > now &&
        typeof claims.sub === 'string' &&
        claims.sub.length > 0 &&
        claims.email_verified === true &&
        typeof claims.email === 'string' &&
        claims.email.toLowerCase().endsWith('@gmail.com')
      ) {
        const key = (await this.keys()).find(
          (item) => item.kid === metadata.kid && item.kty === 'RSA',
        );

        if (
          key &&
          verify(
            'RSA-SHA256',
            Buffer.from(`${header}.${payload}`),
            createPublicKey({ key, format: 'jwk' }),
            Buffer.from(signature!, 'base64url'),
          )
        ) {
          return claims.email.toLowerCase() as string;
        }
      }
    } catch {
      // Reject invalid or unverifiable credentials without exposing token data.
    }

    throw unauthorized('INVALID_GOOGLE_ACCOUNT', 'Không xác minh được tài khoản Gmail đã chọn.');
  }

  private async keys() {
    if (this.certificates && this.certificates.expiresAt > Date.now()) {
      return this.certificates.keys;
    }

    const response = await fetch('https://www.googleapis.com/oauth2/v3/certs', {
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error('Could not get Google signing keys');
    }

    const { keys } = (await response.json()) as { keys: GoogleKey[] };
    const maxAge = /\bmax-age=(\d+)/.exec(response.headers.get('cache-control') ?? '');

    this.certificates = {
      keys,
      expiresAt: Date.now() + Math.min(Number(maxAge?.[1] ?? 0), 300) * 1000,
    };

    return keys;
  }
}
