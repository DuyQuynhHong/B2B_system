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
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './employee-schedules.dto.js';
import * as Queries from './employee-schedules.query.dto.js';
import * as Response from './employee-schedules.response.js';
import { EmployeeSchedulesService } from './employee-schedules.service.js';

@ApiTags('Employee Schedule')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class EmployeeSchedulesController {
  constructor(private readonly service: EmployeeSchedulesService) {}

  @ApiData(Response.ListEmployeeSchedulesResponse, { status: 200, list: true })
  @Get('employee-schedules')
  @HttpCode(200)
  @RequirePermissions('employee-schedules.read')
  @ApiOperation({
    summary: 'Danh sách lịch làm',
    operationId: 'EmployeeSchedulesController_listEmployeeSchedules',
  })
  listEmployeeSchedules(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.EmployeeScheduleQueryDto,
  ) {
    return this.service.listEmployeeSchedules(principal, query);
  }

  @ApiData(Response.ListEmployeeSchedulesResponse, { status: 200, list: true })
  @Get('employee-schedules/me')
  @ApiOperation({ summary: 'Lịch làm của tài khoản đang đăng nhập' })
  listMySchedules(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.MyEmployeeScheduleQueryDto,
  ) {
    return this.service.listMySchedules(principal, query);
  }

  @ApiData(Response.CreateEmployeeScheduleResponse, { status: 201 })
  @Post('employee-schedules')
  @HttpCode(201)
  @RequirePermissions('employee-schedules.write')
  @ApiOperation({
    summary: 'Tạo lịch làm',
    operationId: 'EmployeeSchedulesController_createEmployeeSchedule',
  })
  createEmployeeSchedule(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreateEmployeeScheduleDto,
  ) {
    return this.service.createEmployeeSchedule(principal, body);
  }

  @ApiData(Response.GetEmployeeScheduleResponse, { status: 200 })
  @Get('employee-schedules/:id')
  @HttpCode(200)
  @RequirePermissions('employee-schedules.read')
  @ApiOperation({
    summary: 'Chi tiết lịch làm',
    operationId: 'EmployeeSchedulesController_getEmployeeSchedule',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getEmployeeSchedule(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getEmployeeSchedule(principal, id);
  }

  @ApiData(Response.UpdateEmployeeScheduleResponse, { status: 200 })
  @Patch('employee-schedules/:id')
  @HttpCode(200)
  @RequirePermissions('employee-schedules.write')
  @ApiOperation({
    summary: 'Cập nhật lịch làm',
    operationId: 'EmployeeSchedulesController_updateEmployeeSchedule',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateEmployeeSchedule(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateEmployeeScheduleDto,
  ) {
    return this.service.updateEmployeeSchedule(principal, id, body);
  }

  @ApiData(Response.DeleteEmployeeScheduleResponse, { status: 200 })
  @Delete('employee-schedules/:id')
  @HttpCode(200)
  @RequirePermissions('employee-schedules.write')
  @ApiOperation({
    summary: 'Xóa lịch làm',
    operationId: 'EmployeeSchedulesController_deleteEmployeeSchedule',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  deleteEmployeeSchedule(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.DeleteEmployeeScheduleDto,
  ) {
    return this.service.deleteEmployeeSchedule(principal, id, body);
  }
}
