import { Module } from '@nestjs/common';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { EmployeeSchedulesController } from './employee-schedules.controller.js';
import { EmployeeSchedulesService } from './employee-schedules.service.js';
import { ShiftTemplatesService } from './shift-templates.service.js';
import { StaffWorkspaceController } from './staff-workspace.controller.js';
import { StaffWorkspaceService } from './staff-workspace.service.js';
import { WorkforceAttendanceJob } from './workforce-attendance.job.js';
import { WorkforceController } from './workforce.controller.js';
import { WorkforceService } from './workforce.service.js';

@Module({
  imports: [RetailSharedModule],
  controllers: [EmployeeSchedulesController, StaffWorkspaceController, WorkforceController],
  providers: [
    EmployeeSchedulesService,
    ShiftTemplatesService,
    StaffWorkspaceService,
    WorkforceAttendanceJob,
    WorkforceService,
  ],
  exports: [EmployeeSchedulesService],
})
export class EmployeeSchedulesModule {}
