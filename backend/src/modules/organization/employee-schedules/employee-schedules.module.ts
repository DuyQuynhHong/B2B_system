import { Module } from '@nestjs/common';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { EmployeeSchedulesController } from './employee-schedules.controller.js';
import { EmployeeSchedulesService } from './employee-schedules.service.js';

@Module({
  imports: [RetailSharedModule],
  controllers: [EmployeeSchedulesController],
  providers: [EmployeeSchedulesService],
  exports: [EmployeeSchedulesService],
})
export class EmployeeSchedulesModule {}
