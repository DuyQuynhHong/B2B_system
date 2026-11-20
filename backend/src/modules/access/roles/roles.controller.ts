import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './roles.dto.js';
import * as Queries from './roles.query.dto.js';
import { RolesService } from './roles.service.js';

@ApiTags('Role & Permission')
@ApiBearerAuth()
@Controller()
export class RolesController {
  constructor(private readonly service: RolesService) {}

  @Get('permissions')
  @HttpCode(200)
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'Danh sách quyền', operationId: 'RolesController_listPermissions' })
  listPermissions(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.PermissionQueryDto,
  ) {
    return this.service.listPermissions(principal, query);
  }

  @Get('roles')
  @HttpCode(200)
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'Danh sách vai trò', operationId: 'RolesController_listRoles' })
  listRoles(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: Queries.RoleQueryDto) {
    return this.service.listRoles(principal, query);
  }

  @Post('roles')
  @HttpCode(201)
  @RequirePermissions('roles.write')
  @ApiOperation({ summary: 'Tạo vai trò', operationId: 'RolesController_createRole' })
  createRole(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: Dto.CreateRoleDto) {
    return this.service.createRole(principal, body);
  }

  @Get('roles/:id/permissions')
  @HttpCode(200)
  @RequirePermissions('roles.read')
  @ApiOperation({
    summary: 'Quyền của vai trò',
    operationId: 'RolesController_listRolePermissions',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listRolePermissions(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.listRolePermissions(principal, id);
  }

  @Put('roles/:id/permissions')
  @HttpCode(200)
  @RequirePermissions('roles.permissions')
  @ApiOperation({
    summary: 'Gán quyền cho vai trò',
    operationId: 'RolesController_setRolePermissions',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  setRolePermissions(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.SetRolePermissionsDto,
  ) {
    return this.service.setRolePermissions(principal, id, body);
  }

  @Patch('roles/:id/status')
  @HttpCode(200)
  @RequirePermissions('roles.status')
  @ApiOperation({
    summary: 'Đổi trạng thái vai trò',
    operationId: 'RolesController_updateRoleStatus',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateRoleStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateRoleStatusDto,
  ) {
    return this.service.updateRoleStatus(principal, id, body);
  }

  @Get('roles/:id')
  @HttpCode(200)
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'Chi tiết vai trò', operationId: 'RolesController_getRole' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getRole(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getRole(principal, id);
  }

  @Patch('roles/:id')
  @HttpCode(200)
  @RequirePermissions('roles.write')
  @ApiOperation({ summary: 'Cập nhật vai trò', operationId: 'RolesController_updateRole' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateRole(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateRoleDto,
  ) {
    return this.service.updateRole(principal, id, body);
  }
}
