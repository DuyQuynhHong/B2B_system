import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors } from '../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../common/auth.decorators.js';
import type { AuthPrincipal } from '../identity/auth.types.js';
import { UpdateBusinessDto } from './business.dto.js';
import {
  BusinessLimitsResponse,
  BusinessResponse,
  BusinessUsageResponse,
} from './business.response.js';
import { BusinessService } from './business.service.js';

@ApiTags('Business')
@ApiBearerAuth()
@ApiErrors()
@Controller('business')
export class BusinessController {
  constructor(private readonly business: BusinessService) {}

  @Get()
  @RequirePermissions('business.read')
  @ApiOperation({ summary: 'Get the authenticated business' })
  @ApiData(BusinessResponse)
  get(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.business.get(principal.businessId);
  }

  @Patch()
  @RequirePermissions('business.update')
  @ApiOperation({ summary: 'Update business name or tax code' })
  @ApiData(BusinessResponse)
  update(@CurrentPrincipal() principal: AuthPrincipal, @Body() dto: UpdateBusinessDto) {
    return this.business.update(principal.businessId, dto);
  }

  @Get('usage')
  @RequirePermissions('business.usage.read')
  @ApiOperation({ summary: 'Count tenant resources, including inactive records' })
  @ApiData(BusinessUsageResponse)
  usage(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.business.usage(principal.businessId);
  }

  @Get('limits')
  @RequirePermissions('business.limits.read')
  @ApiOperation({ summary: 'Get effective subscription limits from the plan snapshot' })
  @ApiData(BusinessLimitsResponse)
  limits(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.business.limits(principal.businessId);
  }
}
