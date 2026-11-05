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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData } from '../../../common/api-response.decorators.js';
import { AuthGuard } from '../../../common/auth.guard.js';
import { EmptyActionDto } from '../../../common/request-validation.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import type { AuthenticatedRequest } from '../../identity/common/identity.types.js';
import {
  CancelProductReceiptDto,
  CreateProductReceiptDto,
  ProductReceiptsQueryDto,
  UpdateProductReceiptDto,
} from './product-receipt.dto.js';
import {
  PostProductReceiptResponseModel,
  ProductReceiptDetailResponseModel,
  ProductReceiptResponseModel,
} from './product-receipt.response.js';
import { ProductReceiptsService } from './product-receipts.service.js';

@ApiTags('Product receipts')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('WAREHOUSE', 'PURCHASING', 'MANAGER', 'ADMIN')
@Controller('product-receipts')
export class ProductReceiptsController {
  constructor(private readonly receipts: ProductReceiptsService) {}

  @Get()
  @ApiOperation({ summary: 'List product receipts' })
  @ApiData(ProductReceiptResponseModel, { list: true })
  list(@Query() query: ProductReceiptsQueryDto) {
    return this.receipts.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a product receipt with lines' })
  @ApiData(ProductReceiptDetailResponseModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.receipts.get(id);
  }

  @Post()
  @Roles('WAREHOUSE')
  @ApiOperation({ summary: 'Create a draft receipt; inventory remains unchanged' })
  @ApiData(ProductReceiptDetailResponseModel, { status: 201 })
  create(@Body() dto: CreateProductReceiptDto, @Req() request: AuthenticatedRequest) {
    return this.receipts.create(dto, request.user.id);
  }

  @Patch(':id')
  @Roles('WAREHOUSE')
  @ApiOperation({ summary: 'Update a draft receipt; provided items replace draft lines' })
  @ApiData(ProductReceiptDetailResponseModel)
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateProductReceiptDto,
  ) {
    return this.receipts.update(id, dto);
  }

  @Post(':id/post')
  @HttpCode(200)
  @Roles('WAREHOUSE')
  @ApiOperation({
    summary: 'Post a receipt and atomically update inventory and purchase quantities',
  })
  @ApiData(PostProductReceiptResponseModel)
  post(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() request: AuthenticatedRequest,
    @Body() _dto: EmptyActionDto,
  ) {
    return this.receipts.post(id, request.user.id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('WAREHOUSE', 'MANAGER')
  @ApiOperation({ summary: 'Cancel a draft receipt with a reason' })
  @ApiData(ProductReceiptDetailResponseModel)
  cancel(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CancelProductReceiptDto,
  ) {
    return this.receipts.cancel(id, dto);
  }
}
