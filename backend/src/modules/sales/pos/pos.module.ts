import { Module } from '@nestjs/common';
import { IdentityModule } from '../../identity/identity.module.js';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { PosController } from './pos.controller.js';
import { PosPayosGateway } from './pos-payos.gateway.js';
import { PosPayosService } from './pos-payos.service.js';
import { PosService } from './pos.service.js';

@Module({
  imports: [IdentityModule, RetailSharedModule],
  controllers: [PosController],
  providers: [PosService, PosPayosService, PosPayosGateway],
  exports: [PosService],
})
export class PosModule {}
