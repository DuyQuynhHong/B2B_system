import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthRepository } from './auth/auth.repository.js';
import { AuthService } from './auth/auth.service.js';
import { PasswordResetMailer } from './auth/password-reset-mailer.service.js';
import { PasswordService } from './auth/password.service.js';
import { TokenService } from './auth/token.service.js';
import { RolesGuard } from './common/roles.guard.js';
import { RolesController } from './roles/roles.controller.js';
import { RolesRepository } from './roles/roles.repository.js';
import { RolesService } from './roles/roles.service.js';
import { UsersController } from './users/users.controller.js';
import { UsersRepository } from './users/users.repository.js';
import { UsersService } from './users/users.service.js';

@Global()
@Module({
  imports: [PrismaModule],
  controllers: [AuthController, RolesController, UsersController],
  providers: [
    AuthRepository, RolesRepository, UsersRepository,
    AuthService, RolesService, UsersService, PasswordService, PasswordResetMailer,
    TokenService, AuthGuard, RolesGuard,
  ],
  exports: [AuthGuard, RolesGuard],
})
export class IdentityModule {}
