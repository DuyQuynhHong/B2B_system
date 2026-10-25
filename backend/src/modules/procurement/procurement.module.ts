import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { SuppliersController } from './suppliers/suppliers.controller.js';
import { SuppliersService } from './suppliers/suppliers.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [SuppliersController],
  providers: [SuppliersService],
})
export class ProcurementModule {}
