import { Module } from '@nestjs/common';
import { IdentityModule } from '../../identity/identity.module.js';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [RetailSharedModule, IdentityModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
