import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { DataAccessModule } from './common/authorization/data-access.module.js';
import { ApiResponseInterceptor } from './common/api-response.interceptor.js';
import { validateEnvironment } from './config/validate-env.js';
import { PrismaModule } from './database/prisma.module.js';
import { HealthModule } from './health/health.module.js';
import { BusinessModule } from './modules/business/business.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { RetailModule } from './modules/retail/retail.module.js';
import { SupportModule } from './modules/support/support.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnvironment }),
    PrismaModule,
    DataAccessModule,
    AuditModule,
    HealthModule,
    IdentityModule,
    BusinessModule,
    RetailModule,
    SupportModule,
  ],
  providers: [{ provide: APP_INTERCEPTOR, useClass: ApiResponseInterceptor }],
})
export class AppModule {}
