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
import { DeletedResponse } from '../../../common/responses/operations.response.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './branches.dto.js';
import * as Queries from './branches.query.dto.js';
import * as Response from './branches.response.js';
import { BranchesService } from './branches.service.js';

@ApiTags('Branch')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class BranchesController {
  constructor(private readonly service: BranchesService) {}

  @Delete('branches/:id')
  @RequirePermissions('branches.write', 'branches.status')
  @ApiOperation({ summary: 'Delete a branch without related records' })
  @ApiData(DeletedResponse)
  deleteBranch(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.deleteBranch(principal, id);
  }

  @ApiData(Response.ListBranchesResponse, { status: 200, list: true })
  @Get('branches')
  @HttpCode(200)
  @RequirePermissions('branches.read')
  @ApiOperation({ summary: 'Danh sách chi nhánh', operationId: 'BranchesController_listBranches' })
  listBranches(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.BranchQueryDto,
  ) {
    return this.service.listBranches(principal, query);
  }

  @ApiData(Response.CreateBranchResponse, { status: 201 })
  @Post('branches')
  @HttpCode(201)
  @RequirePermissions('branches.write')
  @ApiOperation({ summary: 'Tạo chi nhánh', operationId: 'BranchesController_createBranch' })
  createBranch(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: Dto.CreateBranchDto) {
    return this.service.createBranch(principal, body);
  }

  @ApiData(Response.GetBranchSummaryResponse, { status: 200 })
  @Get('branches/:id/summary')
  @HttpCode(200)
  @RequirePermissions('branches.read')
  @ApiOperation({
    summary: 'Tổng quan chi nhánh',
    operationId: 'BranchesController_getBranchSummary',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getBranchSummary(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getBranchSummary(principal, id);
  }

  @ApiData(Response.UpdateBranchStatusResponse, { status: 200 })
  @Patch('branches/:id/status')
  @HttpCode(200)
  @RequirePermissions('branches.status')
  @ApiOperation({
    summary: 'Đổi trạng thái chi nhánh',
    operationId: 'BranchesController_updateBranchStatus',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateBranchStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateBranchStatusDto,
  ) {
    return this.service.updateBranchStatus(principal, id, body);
  }

  @ApiData(Response.ListBranchUsersResponse, { status: 200, list: true })
  @Get('branches/:id/users')
  @HttpCode(200)
  @RequirePermissions('branches.read', 'users.read')
  @ApiOperation({
    summary: 'Danh sách nhân viên của chi nhánh',
    operationId: 'BranchesController_listBranchUsers',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listBranchUsers(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.UserQueryDto,
  ) {
    return this.service.listBranchUsers(principal, id, query);
  }

  @ApiData(Response.GetBranchResponse, { status: 200 })
  @Get('branches/:id')
  @HttpCode(200)
  @RequirePermissions('branches.read')
  @ApiOperation({ summary: 'Chi tiết chi nhánh', operationId: 'BranchesController_getBranch' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getBranch(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getBranch(principal, id);
  }

  @ApiData(Response.UpdateBranchResponse, { status: 200 })
  @Patch('branches/:id')
  @HttpCode(200)
  @RequirePermissions('branches.write')
  @ApiOperation({ summary: 'Cập nhật chi nhánh', operationId: 'BranchesController_updateBranch' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateBranch(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateBranchDto,
  ) {
    return this.service.updateBranch(principal, id, body);
  }
}
