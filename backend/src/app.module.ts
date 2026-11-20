import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/validate-env.js';
import { PrismaModule } from './database/prisma.module.js';
import { HealthModule } from './health/health.module.js';
import { BusinessModule } from './modules/business/business.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { RetailModule } from './modules/retail/retail.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnvironment }),
    PrismaModule,
    HealthModule,
    IdentityModule,
    BusinessModule,
    RetailModule,
  ],
})
export class AppModule {}
