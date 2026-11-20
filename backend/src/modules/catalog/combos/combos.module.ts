import { Module } from '@nestjs/common';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { CombosController } from './combos.controller.js';
import { CombosService } from './combos.service.js';

@Module({
  imports: [RetailSharedModule],
  controllers: [CombosController],
  providers: [CombosService],
  exports: [CombosService],
})
export class CombosModule {}
