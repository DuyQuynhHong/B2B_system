import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthRateGuard } from './auth-rate.guard.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { DefaultRolesService } from './default-roles.service.js';
import { LoginOtpDelivery } from './login-otp-delivery.service.js';
import { GoogleIdentity } from './google-identity.service.js';
import { PasswordResetDelivery } from './password-reset-delivery.service.js';
import { PasswordService } from './password.service.js';
import { PlatformAccessGuard } from './platform-access.guard.js';
import { SessionService } from './session.service.js';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    DefaultRolesService,
    PasswordService,
    SessionService,
    PasswordResetDelivery,
    LoginOtpDelivery,
    GoogleIdentity,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PlatformAccessGuard },
    { provide: APP_GUARD, useClass: AuthRateGuard },
  ],
  exports: [PasswordService, SessionService],
})
export class IdentityModule {}
