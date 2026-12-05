import {
  Body,
  Controller,
  Get,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import {
  ChangeQuotationStatusDto,
  EditQuotationDto,
  QuotationDto,
  QuotationQueryDto,
} from './quotations.dto.js';
import { QuotationsService } from './quotations.service.js';

@ApiTags('Quotations')
@ApiBearerAuth()
@Controller('quotations')
class QuotationsController {
  constructor(private readonly service: QuotationsService) {}

  @Get()
  @RequirePermissions('orders.read')
  list(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: QuotationQueryDto) {
    return this.service.list(principal, query);
  }

  @Get(':id')
  @RequirePermissions('orders.read')
  get(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(principal, id);
  }

  @Post()
  @RequirePermissions('orders.write')
  create(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: QuotationDto) {
    return this.service.create(principal, body);
  }

  @Patch(':id')
  @RequirePermissions('orders.write')
  edit(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: EditQuotationDto,
  ) {
    return this.service.edit(principal, id, body);
  }

  @Patch(':id/status')
  @RequirePermissions('orders.write')
  changeStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChangeQuotationStatusDto,
  ) {
    return this.service.changeStatus(principal, id, body);
  }
}

@Module({
  imports: [RetailSharedModule],
  controllers: [QuotationsController],
  providers: [QuotationsService],
  exports: [QuotationsService],
})
export class QuotationsModule {}
