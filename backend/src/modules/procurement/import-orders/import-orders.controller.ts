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
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../../../common/auth.guard.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import type { AuthenticatedRequest } from '../../identity/common/identity.types.js';
import { CreateImportOrderDto } from './dto/create-import-order.dto.js';
import { UpdateImportOrderDto } from './dto/update-import-order.dto.js';
import { ListImportOrdersQueryDto } from './dto/list-import-orders-query.dto.js';
import { CancelImportOrderDto, ImportOrderActionDto } from './dto/import-order-action.dto.js';
import {
  ImportOrderDetailResponseModel,
  ImportOrderResponseModel,
} from './import-order-response.model.js';
import { ApiData } from '../../../common/api-response.decorators.js';
import { ImportOrdersService } from './import-orders.service.js';

@ApiTags('Import orders')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Authentication or session is invalid' })
@ApiForbiddenResponse({ description: 'Account or role is not allowed' })
@ApiBadRequestResponse({ description: 'Invalid dates, order lines or request fields' })
@ApiNotFoundResponse({ description: 'Order, supplier or product does not exist' })
@ApiConflictResponse({
  description: 'Invalid state, inactive references, receipt dependencies or concurrent change',
})
@Controller('import-orders')
@UseGuards(AuthGuard, RolesGuard)
@Roles('PURCHASING', 'WAREHOUSE', 'MANAGER', 'ADMIN')
export class ImportOrdersController {
  constructor(private readonly orders: ImportOrdersService) {}

  @Get()
  @ApiOperation({
    summary: 'List import orders',
    description:
      'Keyword searches the order code; date filters are inclusive and apply to orderDate.',
  })
  @ApiData(ImportOrderResponseModel, { list: true })
  list(@Query() query: ListImportOrdersQueryDto) {
    return this.orders.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an import order with supplier and lines' })
  @ApiData(ImportOrderDetailResponseModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.orders.get(id);
  }

  @Post()
  @Roles('PURCHASING', 'MANAGER', 'ADMIN')
  @ApiOperation({
    summary: 'Create a draft import order',
    description: 'Code, creator, status, received quantities and totals are set by the server.',
  })
  @ApiData(ImportOrderDetailResponseModel, { status: 201 })
  create(@Body() dto: CreateImportOrderDto, @Req() request: AuthenticatedRequest) {
    return this.orders.create(dto, request.user.id);
  }

  @Patch(':id')
  @Roles('PURCHASING', 'MANAGER', 'ADMIN')
  @ApiOperation({
    summary: 'Edit a draft import order',
    description: 'Provided items replace all draft lines; omitted fields are preserved.',
  })
  @ApiData(ImportOrderDetailResponseModel)
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateImportOrderDto,
  ) {
    return this.orders.update(id, dto);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @Roles('PURCHASING')
  @ApiOperation({ summary: 'Submit a draft order for approval' })
  @ApiData(ImportOrderDetailResponseModel)
  submit(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ImportOrderActionDto,
  ) {
    return this.orders.submit(id, dto);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @Roles('MANAGER')
  @ApiOperation({
    summary: 'Approve a submitted order',
    description: 'Approval does not change inventory.',
  })
  @ApiData(ImportOrderDetailResponseModel)
  approve(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ImportOrderActionDto,
  ) {
    return this.orders.approve(id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('PURCHASING', 'MANAGER')
  @ApiOperation({
    summary: 'Cancel an unreceived order',
    description:
      'Allowed from DRAFT, SUBMITTED or APPROVED without outstanding receipts. The reason is appended to the existing note.',
  })
  @ApiData(ImportOrderDetailResponseModel)
  cancel(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CancelImportOrderDto,
  ) {
    return this.orders.cancel(id, dto);
  }
}
