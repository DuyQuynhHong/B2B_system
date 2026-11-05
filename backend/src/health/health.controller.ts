import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { serviceUnavailable } from '../common/http-errors.js';
import { PrismaService } from '../database/prisma.service.js';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Liveness: API process is running' })
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiResponse({ status: 503, description: 'Database unavailable' })
  @ApiOperation({ summary: 'Readiness: database connection responds' })
  async ready() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw serviceUnavailable('DATABASE_UNAVAILABLE', 'Database is unavailable');
    }

    return { status: 'ready' };
  }
}
