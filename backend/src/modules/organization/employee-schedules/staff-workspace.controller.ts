import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { StaffAttendanceRangeDto } from './staff-workspace.dto.js';
import { StaffWorkspaceService } from './staff-workspace.service.js';

@ApiTags('Staff Workspace')
@ApiBearerAuth()
@ApiErrors()
@Controller('staff')
export class StaffWorkspaceController {
  constructor(private readonly service: StaffWorkspaceService) {}

  @Get('attendance')
  @ApiOperation({ summary: 'Xem lịch sử chấm công của mình và ngày lễ theo khoảng ngày' })
  listAttendance(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: StaffAttendanceRangeDto,
  ) {
    return this.service.listAttendance(principal, query);
  }

  @Get('attendance/today')
  @ApiOperation({ summary: 'Xem bản chấm công hiện tại' })
  getAttendance(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.service.getAttendance(principal);
  }

  @Post('attendance/check-in')
  @HttpCode(200)
  @ApiOperation({ summary: 'Ghi giờ vào theo thời gian máy chủ' })
  checkIn(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.service.checkIn(principal);
  }

  @Post('attendance/:id/check-out')
  @HttpCode(200)
  @ApiOperation({ summary: 'Ghi giờ ra cho bản chấm công của mình' })
  checkOut(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.checkOut(principal, id);
  }
}
