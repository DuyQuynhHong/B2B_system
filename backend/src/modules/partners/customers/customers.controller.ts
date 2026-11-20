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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import type { UploadedAsset } from '../../retail/retail.types.js';
import * as Dto from './customers.dto.js';
import * as Queries from './customers.query.dto.js';
import { CustomersService } from './customers.service.js';

@ApiTags('Customer')
@ApiBearerAuth()
@Controller()
export class CustomersController {
  constructor(private readonly service: CustomersService) {}

  @Post('customers/import')
  @HttpCode(200)
  @RequirePermissions('customers.import')
  @ApiOperation({
    summary: 'Nhập khách hàng từ file',
    operationId: 'CustomersController_importCustomers',
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  @ApiConsumes('application/json', 'multipart/form-data')
  importCustomers(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.ImportCustomersDto,
    @UploadedFile() file?: UploadedAsset,
  ) {
    return this.service.importCustomers(principal, body, file);
  }

  @Get('customers/export')
  @HttpCode(200)
  @RequirePermissions('customers.export')
  @ApiOperation({ summary: 'Xuất khách hàng', operationId: 'CustomersController_exportCustomers' })
  exportCustomers(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.CustomerQueryDto,
  ) {
    return this.service.exportCustomers(principal, query);
  }

  @Get('customers')
  @HttpCode(200)
  @RequirePermissions('customers.read')
  @ApiOperation({
    summary: 'Danh sách khách hàng',
    operationId: 'CustomersController_listCustomers',
  })
  listCustomers(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.CustomerQueryDto,
  ) {
    return this.service.listCustomers(principal, query);
  }

  @Post('customers')
  @HttpCode(201)
  @RequirePermissions('customers.write')
  @ApiOperation({ summary: 'Tạo khách hàng', operationId: 'CustomersController_createCustomer' })
  createCustomer(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreateCustomerDto,
  ) {
    return this.service.createCustomer(principal, body);
  }

  @Get('customers/:id/returns')
  @HttpCode(200)
  @RequirePermissions('customers.read')
  @ApiOperation({
    summary: 'Lịch sử hoàn hàng',
    operationId: 'CustomersController_listCustomerReturns',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listCustomerReturns(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.SaleReturnQueryDto,
  ) {
    return this.service.listCustomerReturns(principal, id, query);
  }

  @Get('customers/:id/summary')
  @HttpCode(200)
  @RequirePermissions('customers.read')
  @ApiOperation({
    summary: 'Tổng quan khách hàng',
    operationId: 'CustomersController_getCustomerSummary',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getCustomerSummary(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getCustomerSummary(principal, id);
  }

  @Patch('customers/:id/status')
  @HttpCode(200)
  @RequirePermissions('customers.status')
  @ApiOperation({
    summary: 'Đổi trạng thái khách hàng',
    operationId: 'CustomersController_updateCustomerStatus',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateCustomerStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateCustomerStatusDto,
  ) {
    return this.service.updateCustomerStatus(principal, id, body);
  }

  @Get('customers/:id/orders')
  @HttpCode(200)
  @RequirePermissions('customers.read')
  @ApiOperation({
    summary: 'Lịch sử đơn hàng',
    operationId: 'CustomersController_listCustomerOrders',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listCustomerOrders(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.OrderQueryDto,
  ) {
    return this.service.listCustomerOrders(principal, id, query);
  }

  @Get('customers/:id')
  @HttpCode(200)
  @RequirePermissions('customers.read')
  @ApiOperation({ summary: 'Chi tiết khách hàng', operationId: 'CustomersController_getCustomer' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getCustomer(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getCustomer(principal, id);
  }

  @Patch('customers/:id')
  @HttpCode(200)
  @RequirePermissions('customers.write')
  @ApiOperation({
    summary: 'Cập nhật khách hàng',
    operationId: 'CustomersController_updateCustomer',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateCustomer(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateCustomerDto,
  ) {
    return this.service.updateCustomer(principal, id, body);
  }
}
