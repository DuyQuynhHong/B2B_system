import { Body, Controller, Get, Post } from '@nestjs/common';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { CurrentPrincipal } from '../../common/auth.decorators.js';
import { PrismaService } from '../../database/prisma.service.js';
import { isLocationScoped, type AuthPrincipal } from '../identity/auth.types.js';

class CreateSupportTicketDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsIn(['LOW', 'MEDIUM', 'HIGH'])
  priority!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  description!: string;
}

@Controller('support-tickets')
export class SupportController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.prisma.supportTicket.findMany({
      where: {
        businessId: principal.businessId,
        ...(principal.isBusinessManager && !isLocationScoped(principal)
          ? {}
          : { createdById: principal.userId }),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  @Post()
  create(@CurrentPrincipal() principal: AuthPrincipal, @Body() dto: CreateSupportTicketDto) {
    return this.prisma.supportTicket.create({
      data: {
        businessId: principal.businessId,
        createdById: principal.userId,
        title: dto.title.trim(),
        priority: dto.priority,
        description: dto.description.trim(),
      },
    });
  }
}
