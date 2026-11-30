import { Module } from '@nestjs/common';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { EmployeeSchedulesController } from './employee-schedules.controller.js';
import { EmployeeSchedulesService } from './employee-schedules.service.js';
import { StaffWorkspaceController } from './staff-workspace.controller.js';
import { StaffWorkspaceService } from './staff-workspace.service.js';

@Module({
  imports: [RetailSharedModule],
  controllers: [EmployeeSchedulesController, StaffWorkspaceController],
  providers: [EmployeeSchedulesService, StaffWorkspaceService],
  exports: [EmployeeSchedulesService],
})
export class EmployeeSchedulesModule {}
