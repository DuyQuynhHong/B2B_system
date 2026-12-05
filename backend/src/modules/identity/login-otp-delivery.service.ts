import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { serviceUnavailable } from '../../common/http-errors.js';

@Injectable()
export class LoginOtpDelivery {
  constructor(private readonly config: ConfigService) {}

  settings() {
    const secret = this.config.get<string>('LOGIN_OTP_SECRET');
    const apiKey = this.config.get<string>('LOGIN_OTP_RESEND_API_KEY');
    const from = this.config.get<string>('LOGIN_OTP_FROM');
    const file =
      this.config.get<string>('NODE_ENV') === 'development' &&
      this.config.get<string>('LOGIN_OTP_DELIVERY') === 'file';

    if (!secret || secret.length < 32 || (!file && (!apiKey || !from))) {
      throw serviceUnavailable(
        'LOGIN_OTP_UNAVAILABLE',
        'Gửi mã OTP qua email chưa được thiết lập.',
      );
    }

    return { secret, apiKey, from, file };
  }

  async send(
    email: string,
    code: string,
    deliveryId: string,
    purpose: 'login' | 'registration' = 'login',
  ) {
    const { apiKey, from, file } = this.settings();

    try {
      if (file) {
        const directory = resolve(process.cwd(), '.local/login-otp');

        await mkdir(directory, { recursive: true });
        await writeFile(
          resolve(directory, `${deliveryId}.json`),
          JSON.stringify({ to: email, code }),
          {
            encoding: 'utf8',
            mode: 0o600,
            flag: 'wx',
          },
        );

        return;
      }

      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': deliveryId,
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject: purpose === 'login' ? 'Mã đăng nhập DH Kiot' : 'Mã xác nhận đăng ký DH Kiot',
          text: `Mã xác minh DH Kiot của bạn là ${code}. Mã chỉ dùng một lần.`,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (response.ok) {
        return;
      }
    } catch {
      // Keep delivery errors free of recipient data and OTP values.
    }

    throw serviceUnavailable(
      'LOGIN_OTP_DELIVERY_FAILED',
      'Không gửi được mã OTP. Vui lòng thử lại.',
    );
  }
}
