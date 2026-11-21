import { Global, Module } from '@nestjs/common';
import { RequestContext } from '../../common/request-context.service.js';
import { PrismaModule } from '../../database/prisma.module.js';
import { AuditController } from './audit.controller.js';
import { AuditReader } from './audit-reader.service.js';
import { AuditService } from './audit.service.js';

@Global()
@Module({
  imports: [PrismaModule],
  controllers: [AuditController],
  providers: [AuditService, AuditReader, RequestContext],
  exports: [AuditService, RequestContext],
})
export class AuditModule {}
