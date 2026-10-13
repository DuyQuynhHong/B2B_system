import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { mapRole } from './identity.mapper.js';
import type { RoleResponse } from './identity.types.js';

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<RoleResponse[]> {
    return (await this.prisma.roles.findMany({ orderBy: { name: 'asc' } })).map(mapRole);
  }
}
