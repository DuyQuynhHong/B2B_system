import { Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';
import { PrismaWriteService } from './prisma-write.service.js';

@Module({
  providers: [PrismaService, PrismaWriteService],
  exports: [PrismaService, PrismaWriteService],
})
export class PrismaModule {}
