import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { serviceUnavailable } from '../../../common/http-errors.js';

@Injectable()
export class PasswordResetMailer {
  private readonly logger = new Logger(PasswordResetMailer.name);

  constructor(private readonly config: ConfigService) {}

  async send(email: string, token: string): Promise<void> {
    const frontendUrl = this.config.getOrThrow<string>('FRONTEND_URL');
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('RESET_MAIL_FROM');
    const resetUrl = `${frontendUrl.replace(/\/$/, '')}/reset-password/${encodeURIComponent(token)}`;

    if (!apiKey || !from) {
      if (this.config.get<string>('NODE_ENV') === 'production') {
        throw serviceUnavailable('MAIL_NOT_CONFIGURED', 'Password reset email is unavailable');
      }

      this.logger.warn(`Development password reset link for ${email}: ${resetUrl}`);

      return;
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [email],
          subject: 'Reset your B2B System password',
          html: `<p>Use the following link to reset your password:</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>This link expires in 15 minutes.</p>`,
        }),
      });

      if (!response.ok) {
        throw serviceUnavailable('MAIL_DELIVERY_FAILED', 'Could not send password reset email');
      }
    } catch {
      throw serviceUnavailable('MAIL_DELIVERY_FAILED', 'Could not send password reset email');
    }
  }
}
