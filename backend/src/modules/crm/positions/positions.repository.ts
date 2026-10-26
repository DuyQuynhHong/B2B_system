import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { NamedDto, UpdatePositionDto } from '../shared/crm-base.dto.js';
import { CrmListQueryDto } from '../shared/crm-list-query.dto.js';
import { isPrismaError } from '../shared/crm-persistence-errors.js';
import { positionError } from './positions.errors.js';

@Injectable()
export class PositionsRepository {
  constructor(private readonly prisma: PrismaService) { }
  async findPage(query: CrmListQueryDto) {
    const where: Prisma.positionsWhereInput = query.keyword ? { name: { contains: query.keyword, mode: 'insensitive' } } : {};
    const [rows, total] = await Promise.all([
      this.prisma.positions.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.positions.count({ where }),
    ]);
    return { rows, total };
  }
  async create(dto: NamedDto) {
    try {
      return await this.prisma.positions.create({ data: dto });
    }
    catch (e) { this.rethrow(e); }
  }
  async update(id: string, dto: UpdatePositionDto) {
    try {
      return await this.prisma.positions.update({
        where: { id },
        data: dto
      });
    }
    catch (e) { this.rethrow(e); }
  }
  private rethrow(error: unknown): never {
    if (isPrismaError(error, 'P2025')) throw positionError('POSITION_NOT_FOUND');
    if (isPrismaError(error, 'P2002')) throw positionError('POSITION_CONFLICT');
    if (isPrismaError(error, 'P2003')) throw positionError('POSITION_IN_USE');
    throw error;
  }
}
