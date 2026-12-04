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
import * as Dto from './holidays.dto.js';
import * as Queries from './holidays.query.dto.js';
import * as Response from './holidays.response.js';
import { HolidaysService } from './holidays.service.js';

@ApiTags('Holiday')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class HolidaysController {
  constructor(private readonly service: HolidaysService) {}

  @ApiData(Response.ListHolidaysResponse, { status: 200, list: true })
  @Get('holidays')
  @HttpCode(200)
  @RequirePermissions('holidays.read')
  @ApiOperation({ summary: 'Danh sách ngày nghỉ', operationId: 'HolidaysController_listHolidays' })
  listHolidays(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.HolidayQueryDto,
  ) {
    return this.service.listHolidays(principal, query);
  }

  @ApiData(Response.CreateHolidayResponse, { status: 201 })
  @Post('holidays')
  @HttpCode(201)
  @RequirePermissions('holidays.write')
  @ApiOperation({ summary: 'Tạo ngày nghỉ', operationId: 'HolidaysController_createHoliday' })
  createHoliday(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: Dto.CreateHolidayDto) {
    return this.service.createHoliday(principal, body);
  }

  @Post('holidays/sync-vietnam')
  @HttpCode(200)
  @RequirePermissions('holidays.write')
  @ApiData(Response.SyncVietnamHolidaysResponse, { status: 200 })
  @ApiOperation({ summary: 'Đồng bộ ngày lễ Việt Nam của năm hiện tại' })
  syncVietnamHolidays(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.service.syncVietnamHolidays(principal);
  }

  @ApiData(Response.GetHolidayResponse, { status: 200 })
  @Get('holidays/:id')
  @HttpCode(200)
  @RequirePermissions('holidays.read')
  @ApiOperation({ summary: 'Chi tiết ngày nghỉ', operationId: 'HolidaysController_getHoliday' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getHoliday(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getHoliday(principal, id);
  }

  @ApiData(Response.UpdateHolidayResponse, { status: 200 })
  @Patch('holidays/:id')
  @HttpCode(200)
  @RequirePermissions('holidays.write')
  @ApiOperation({ summary: 'Cập nhật ngày nghỉ', operationId: 'HolidaysController_updateHoliday' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateHoliday(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateHolidayDto,
  ) {
    return this.service.updateHoliday(principal, id, body);
  }

  @ApiData(Response.DeleteHolidayResponse, { status: 200 })
  @Delete('holidays/:id')
  @HttpCode(200)
  @RequirePermissions('holidays.write')
  @ApiOperation({ summary: 'Xóa ngày nghỉ', operationId: 'HolidaysController_deleteHoliday' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  deleteHoliday(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.DeleteHolidayDto,
  ) {
    return this.service.deleteHoliday(principal, id, body);
  }
}
