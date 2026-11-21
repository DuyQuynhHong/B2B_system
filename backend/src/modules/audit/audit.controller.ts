import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors } from '../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../common/auth.decorators.js';
import { AuditReader } from './audit-reader.service.js';
import type { AuthPrincipal } from '../identity/auth.types.js';
import { AuditQueryDto } from './audit.query.dto.js';
import { AuditLogResponse } from './audit.response.js';

@ApiTags('Audit')
@ApiBearerAuth()
@ApiErrors()
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly reader: AuditReader) {}

  @Get()
  @RequirePermissions('audit.read')
  @ApiOperation({ summary: 'Read committed business changes; snapshots exclude credentials' })
  @ApiData(AuditLogResponse, { list: true })
  list(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: AuditQueryDto) {
    return this.reader.list(principal, query);
  }
}
