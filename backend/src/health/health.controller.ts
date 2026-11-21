import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData } from '../common/api-response.decorators.js';
import { Public } from '../common/auth.decorators.js';
import { HealthResponse } from './health.response.js';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  @Public()
  @ApiOperation({ summary: 'Liveness: API process is running' })
  @ApiData(HealthResponse)
  live() {
    return { status: 'ok' };
  }
}
