import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData } from '../../common/api-response.decorators.js';
import { AuthGuard } from '../../common/auth.guard.js';
import { Roles } from '../identity/auth/auth.decorators.js';
import type { AuthenticatedRequest } from '../identity/common/identity.types.js';
import { RolesGuard } from '../identity/common/roles.guard.js';
import {
  ApprovalReasonDto,
  ApprovalRequestsQueryDto,
  RejectApprovalDto,
} from './approval-request.dto.js';
import { ApprovalRequestResponseModel } from './approval-request.response.js';
import { ApprovalRequestsService } from './approval-requests.service.js';

@ApiTags('Approvals')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'PURCHASING', 'WAREHOUSE', 'DELIVERY', 'ACCOUNTANT', 'MANAGER', 'ADMIN')
@Controller('approval-requests')
export class ApprovalRequestsController {
  constructor(private readonly approvals: ApprovalRequestsService) {}

  @Get()
  @ApiOperation({ summary: 'List approval requests visible to the current user' })
  @ApiData(ApprovalRequestResponseModel, { list: true })
  list(@Query() query: ApprovalRequestsQueryDto, @Req() request: AuthenticatedRequest) {
    return this.approvals.list(query, request.user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an approval request' })
  @ApiData(ApprovalRequestResponseModel)
  get(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.approvals.get(id, request.user);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @Roles('MANAGER')
  @ApiOperation({ summary: 'Approve a pending request and update its referenced entity' })
  @ApiData(ApprovalRequestResponseModel)
  approve(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ApprovalReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.approvals.process(id, 'APPROVED', dto.reason, request.user.id);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @Roles('MANAGER')
  @ApiOperation({ summary: 'Reject a pending request and update its referenced entity' })
  @ApiData(ApprovalRequestResponseModel)
  reject(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: RejectApprovalDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.approvals.process(id, 'REJECTED', dto.reason, request.user.id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('SALES', 'PURCHASING', 'WAREHOUSE', 'DELIVERY', 'ACCOUNTANT', 'MANAGER')
  @ApiOperation({ summary: 'Cancel a pending request as its requester or a manager' })
  @ApiData(ApprovalRequestResponseModel)
  cancel(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ApprovalReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.approvals.cancel(id, dto.reason, request.user);
  }
}
