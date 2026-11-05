import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../../../common/auth.guard.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import { PricingResolveDto } from './pricing-resolve.dto.js';
import { PricingResolveService } from './pricing-resolve.service.js';

@ApiTags('Pricing')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'MANAGER', 'ADMIN')
@Controller('pricing')
export class PricingResolveController {
  constructor(private readonly service: PricingResolveService) {}

  @Post('resolve')
  @HttpCode(200)
  @ApiOperation({ summary: 'Resolve applicable prices and discounts' })
  resolve(@Body() dto: PricingResolveDto) {
    return this.service.resolve(dto);
  }
}
