import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { PasswordService } from './password.service.js';
import { PasswordResetMailer } from './password-reset-mailer.service.js';
import { RolesController } from './roles.controller.js';
import { RolesGuard } from './roles.guard.js';
import { RolesService } from './roles.service.js';
import { TokenService } from './token.service.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Global()
@Module({
  imports: [PrismaModule],
  controllers: [AuthController, RolesController, UsersController],
  providers: [
    AuthService, RolesService, UsersService, PasswordService, PasswordResetMailer,
    TokenService, AuthGuard, RolesGuard,
  ],
  exports: [AuthGuard, RolesGuard],
})
export class IdentityModule {}
