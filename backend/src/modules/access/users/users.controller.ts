import {
  Body,
  Controller,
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
import * as Dto from './users.dto.js';
import * as Queries from './users.query.dto.js';
import * as Response from './users.response.js';
import { UsersService } from './users.service.js';

@ApiTags('User')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class UsersController {
  constructor(private readonly service: UsersService) {}

  @Get('users/location-managers/:kind/:id')
  @RequirePermissions('users.role')
  @ApiOperation({ summary: 'Xem quản lý và nhân viên đủ điều kiện tại địa điểm' })
  @ApiParam({ name: 'kind', enum: ['branches', 'warehouses'] })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiData(Response.LocationManagerCandidatesResponse)
  getLocationManager(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.LocationManagerQueryDto,
  ) {
    return this.service.getLocationManager(principal, kind, id, query);
  }

  @Patch('users/location-managers/:kind/:id')
  @RequirePermissions('users.role')
  @ApiOperation({ summary: 'Đổi quản lý của chi nhánh hoặc kho' })
  @ApiParam({ name: 'kind', enum: ['branches', 'warehouses'] })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiData(Response.AssignLocationManagerResponse)
  assignLocationManager(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.AssignLocationManagerDto,
  ) {
    return this.service.assignLocationManager(principal, kind, id, body);
  }

  @ApiData(Response.ListUsersResponse, { status: 200, list: true })
  @Get('users')
  @HttpCode(200)
  @RequirePermissions('users.read')
  @ApiOperation({ summary: 'Danh sách nhân viên', operationId: 'UsersController_listUsers' })
  listUsers(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: Queries.UserQueryDto) {
    return this.service.listUsers(principal, query);
  }

  @ApiData(Response.CreateUserResponse, { status: 201 })
  @Post('users')
  @HttpCode(201)
  @RequirePermissions('users.write')
  @ApiOperation({ summary: 'Tạo nhân viên', operationId: 'UsersController_createUser' })
  createUser(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: Dto.CreateUserDto) {
    return this.service.createUser(principal, body);
  }

  @ApiData(Response.ResetUserPasswordResponse, { status: 200 })
  @Post('users/:id/reset-password')
  @HttpCode(200)
  @RequirePermissions('users.reset-password')
  @ApiOperation({
    summary: 'Đặt lại mật khẩu nhân viên',
    operationId: 'UsersController_resetUserPassword',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  resetUserPassword(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ResetUserPasswordDto,
  ) {
    return this.service.resetUserPassword(principal, id, body);
  }

  @ApiData(Response.UpdateUserStatusResponse, { status: 200 })
  @Patch('users/:id/status')
  @HttpCode(200)
  @RequirePermissions('users.status')
  @ApiOperation({
    summary: 'Đổi trạng thái nhân viên',
    operationId: 'UsersController_updateUserStatus',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateUserStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateUserStatusDto,
  ) {
    return this.service.updateUserStatus(principal, id, body);
  }

  @ApiData(Response.MoveUserToBranchResponse, { status: 200 })
  @Patch('users/:id/branch')
  @HttpCode(200)
  @RequirePermissions('users.branch')
  @ApiOperation({ summary: 'Chuyển chi nhánh', operationId: 'UsersController_moveUserToBranch' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  moveUserToBranch(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.MoveUserToBranchDto,
  ) {
    return this.service.moveUserToBranch(principal, id, body);
  }

  @ApiData(Response.ChangeUserRoleResponse, { status: 200 })
  @Patch('users/:id/role')
  @HttpCode(200)
  @RequirePermissions('users.role')
  @ApiOperation({ summary: 'Đổi vai trò', operationId: 'UsersController_changeUserRole' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  changeUserRole(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ChangeUserRoleDto,
  ) {
    return this.service.changeUserRole(principal, id, body);
  }

  @ApiData(Response.GetUserResponse, { status: 200 })
  @Get('users/:id')
  @HttpCode(200)
  @RequirePermissions('users.read')
  @ApiOperation({ summary: 'Chi tiết nhân viên', operationId: 'UsersController_getUser' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getUser(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getUser(principal, id);
  }

  @ApiData(Response.UpdateUserResponse, { status: 200 })
  @Patch('users/:id')
  @HttpCode(200)
  @RequirePermissions('users.write')
  @ApiOperation({ summary: 'Cập nhật nhân viên', operationId: 'UsersController_updateUser' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateUser(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateUserDto,
  ) {
    return this.service.updateUser(principal, id, body);
  }
}
