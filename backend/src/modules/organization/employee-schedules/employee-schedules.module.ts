import { Module } from '@nestjs/common';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { EmployeeSchedulesController } from './employee-schedules.controller.js';
import { EmployeeSchedulesService } from './employee-schedules.service.js';
import { ShiftTemplatesService } from './shift-templates.service.js';
import { StaffWorkspaceController } from './staff-workspace.controller.js';
import { StaffWorkspaceService } from './staff-workspace.service.js';
import { WorkforceController } from './workforce.controller.js';
import { WorkforceRequestsService } from './workforce-requests.service.js';
import { WorkforceService } from './workforce.service.js';

@Module({
  imports: [RetailSharedModule],
  controllers: [EmployeeSchedulesController, StaffWorkspaceController, WorkforceController],
  providers: [
    EmployeeSchedulesService,
    ShiftTemplatesService,
    StaffWorkspaceService,
    WorkforceService,
    WorkforceRequestsService,
  ],
  exports: [EmployeeSchedulesService],
})
export class EmployeeSchedulesModule {}
