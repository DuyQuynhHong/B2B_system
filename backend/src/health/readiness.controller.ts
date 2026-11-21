import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiData } from '../common/api-response.decorators.js';
import { Public } from '../common/auth.decorators.js';
import { PrismaService } from '../database/prisma.service.js';
import { HealthResponse } from './health.response.js';

@ApiTags('Health')
@Controller('health/ready')
export class ReadinessController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Readiness: database is reachable and current migrations are applied' })
  @ApiData(HealthResponse)
  @ApiResponse({ status: 503, description: 'Database or schema unavailable' })
  async ready() {
    try {
      // Exercise the newest schema, not only connectivity.
      await this.prisma.auditLog.findFirst({ select: { id: true } });

      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException({ code: 'NOT_READY', message: 'Service is not ready' });
    }
  }
}
