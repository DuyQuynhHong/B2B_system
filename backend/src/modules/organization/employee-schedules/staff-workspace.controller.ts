import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import { PageQueryDto } from '../../../common/request-validation.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import {
  ReviewStaffScheduleRequestDto,
  StaffAttendanceRangeDto,
  StaffScheduleRequestDto,
} from './staff-workspace.dto.js';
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

  @Get('schedule-requests')
  @ApiOperation({ summary: 'Xem yêu cầu đăng ký ca của mình' })
  listMyRequests(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: PageQueryDto) {
    return this.service.listRequests(principal, query);
  }

  @Post('schedule-requests')
  @ApiOperation({ summary: 'Gửi yêu cầu đăng ký ca' })
  createRequest(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: StaffScheduleRequestDto,
  ) {
    return this.service.saveRequest(principal, body);
  }

  @Patch('schedule-requests/:id')
  @ApiOperation({ summary: 'Sửa yêu cầu đăng ký ca đang chờ duyệt' })
  updateRequest(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: StaffScheduleRequestDto,
  ) {
    return this.service.saveRequest(principal, body, id);
  }

  @Delete('schedule-requests/:id')
  @ApiOperation({ summary: 'Rút yêu cầu đăng ký ca đang chờ duyệt' })
  withdrawRequest(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.withdrawRequest(principal, id);
  }

  @Get('schedule-requests/review')
  @RequirePermissions('employee-schedules.write')
  @ApiOperation({ summary: 'Xem yêu cầu đăng ký ca cần duyệt' })
  listPendingRequests(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: PageQueryDto) {
    return this.service.listRequests(principal, query, true);
  }

  @Patch('schedule-requests/:id/review')
  @RequirePermissions('employee-schedules.write')
  @ApiOperation({ summary: 'Duyệt hoặc từ chối đăng ký ca' })
  reviewRequest(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReviewStaffScheduleRequestDto,
  ) {
    return this.service.reviewRequest(principal, id, body.status);
  }
}
