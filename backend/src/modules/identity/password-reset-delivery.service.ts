import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { serviceUnavailable } from '../../common/http-errors.js';

@Injectable()
export class PasswordResetDelivery {
  constructor(private readonly config: ConfigService) {}

  assertAvailable() {
    if (
      this.config.get<string>('PASSWORD_RESET_DELIVERY') !== 'file' ||
      this.config.get<string>('NODE_ENV') === 'production'
    ) {
      throw serviceUnavailable(
        'PASSWORD_RESET_UNAVAILABLE',
        'Password reset delivery is not configured',
      );
    }
  }

  async send(email: string, token: string) {
    this.assertAvailable();
    const directory = resolve(process.cwd(), '.local/password-reset');
    const url = new URL('reset-password', `${this.config.getOrThrow<string>('FRONTEND_URL')}/`);

    url.searchParams.set('token', token);
    await mkdir(directory, { recursive: true });
    await writeFile(
      resolve(directory, `${randomUUID()}.json`),
      JSON.stringify(
        {
          to: email,
          resetUrl: url.href,
          createdAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      { encoding: 'utf8', mode: 0o600, flag: 'wx' },
    );
  }
}
