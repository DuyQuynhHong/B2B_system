import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { ApprovalRequestsController } from './approval-requests.controller.js';
import { ApprovalRequestsService } from './approval-requests.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [ApprovalRequestsController],
  providers: [ApprovalRequestsService],
})
export class ApprovalsModule {}
