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
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './deliveries.dto.js';
import * as Queries from './deliveries.query.dto.js';
import { DeliveriesService } from './deliveries.service.js';

@ApiTags('Delivery')
@ApiBearerAuth()
@Controller()
export class DeliveriesController {
  constructor(private readonly service: DeliveriesService) {}

  @Get('deliveries/export')
  @HttpCode(200)
  @RequirePermissions('deliveries.export')
  @ApiOperation({ summary: 'Xuất giao hàng', operationId: 'DeliveriesController_exportDeliveries' })
  exportDeliveries(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.DeliveryQueryDto,
  ) {
    return this.service.exportDeliveries(principal, query);
  }

  @Get('deliveries/my')
  @HttpCode(200)
  @RequirePermissions('deliveries.my')
  @ApiOperation({
    summary: 'Đơn giao của tôi',
    operationId: 'DeliveriesController_listMyDeliveries',
  })
  listMyDeliveries(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.DeliveryQueryDto,
  ) {
    return this.service.listMyDeliveries(principal, query);
  }

  @Get('deliveries')
  @HttpCode(200)
  @RequirePermissions('deliveries.read')
  @ApiOperation({
    summary: 'Danh sách giao hàng',
    operationId: 'DeliveriesController_listDeliveries',
  })
  listDeliveries(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.DeliveryQueryDto,
  ) {
    return this.service.listDeliveries(principal, query);
  }

  @Post('deliveries')
  @HttpCode(201)
  @RequirePermissions('deliveries.write')
  @ApiOperation({ summary: 'Tạo giao hàng', operationId: 'DeliveriesController_createDelivery' })
  createDelivery(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreateDeliveryDto,
  ) {
    return this.service.createDelivery(principal, body);
  }

  @Post('deliveries/:id/unassign')
  @HttpCode(200)
  @RequirePermissions('deliveries.unassign')
  @ApiOperation({ summary: 'Bỏ phân công', operationId: 'DeliveriesController_unassignDelivery' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  unassignDelivery(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UnassignDeliveryDto,
  ) {
    return this.service.unassignDelivery(principal, id, body);
  }

  @Post('deliveries/:id/complete')
  @HttpCode(200)
  @RequirePermissions('deliveries.complete')
  @ApiOperation({
    summary: 'Giao thành công',
    operationId: 'DeliveriesController_completeDelivery',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  completeDelivery(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CompleteDeliveryDto,
  ) {
    return this.service.completeDelivery(principal, id, body);
  }

  @Post('deliveries/:id/assign')
  @HttpCode(200)
  @RequirePermissions('deliveries.assign')
  @ApiOperation({
    summary: 'Phân công nhân viên giao',
    operationId: 'DeliveriesController_assignDelivery',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  assignDelivery(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.AssignDeliveryDto,
  ) {
    return this.service.assignDelivery(principal, id, body);
  }

  @Post('deliveries/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('deliveries.cancel')
  @ApiOperation({ summary: 'Hủy giao hàng', operationId: 'DeliveriesController_cancelDelivery' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  cancelDelivery(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CancelDeliveryDto,
  ) {
    return this.service.cancelDelivery(principal, id, body);
  }

  @Post('deliveries/:id/start')
  @HttpCode(200)
  @RequirePermissions('deliveries.start')
  @ApiOperation({ summary: 'Bắt đầu giao', operationId: 'DeliveriesController_startDelivery' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  startDelivery(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.StartDeliveryDto,
  ) {
    return this.service.startDelivery(principal, id, body);
  }

  @Post('deliveries/:id/fail')
  @HttpCode(200)
  @RequirePermissions('deliveries.fail')
  @ApiOperation({ summary: 'Giao thất bại', operationId: 'DeliveriesController_failDelivery' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  failDelivery(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.FailDeliveryDto,
  ) {
    return this.service.failDelivery(principal, id, body);
  }

  @Get('deliveries/:id')
  @HttpCode(200)
  @RequirePermissions('deliveries.read')
  @ApiOperation({ summary: 'Chi tiết giao hàng', operationId: 'DeliveriesController_getDelivery' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getDelivery(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getDelivery(principal, id);
  }

  @Patch('deliveries/:id')
  @HttpCode(200)
  @RequirePermissions('deliveries.write')
  @ApiOperation({
    summary: 'Cập nhật giao hàng',
    operationId: 'DeliveriesController_updateDelivery',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateDelivery(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateDeliveryDto,
  ) {
    return this.service.updateDelivery(principal, id, body);
  }
}
