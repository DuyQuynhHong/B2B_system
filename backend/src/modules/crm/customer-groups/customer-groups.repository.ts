import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { CreateCustomerGroupDto, UpdateCustomerGroupDto } from '../shared/crm-base.dto.js';
import { CrmListQueryDto } from '../shared/crm-list-query.dto.js';
import { isPrismaError } from '../../../common/prisma-errors.js';
import { customerGroupError } from './customer-groups.errors.js';

@Injectable()
export class CustomerGroupsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPage(query: CrmListQueryDto) {
    const where: Prisma.customer_groupsWhereInput = query.keyword
      ? { name: { contains: query.keyword, mode: 'insensitive' } }
      : {};
    const [rows, total] = await Promise.all([
      this.prisma.customer_groups.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.customer_groups.count({ where }),
    ]);

    return { rows, total };
  }

  async create(dto: CreateCustomerGroupDto) {
    try {
      return await this.prisma.customer_groups.create({
        data: { name: dto.name, description: dto.description ?? null },
      });
    } catch (error) {
      this.rethrow(error);
    }
  }

  async update(id: string, dto: UpdateCustomerGroupDto) {
    try {
      return await this.prisma.customer_groups.update({ where: { id }, data: dto });
    } catch (error) {
      this.rethrow(error);
    }
  }

  private rethrow(error: unknown): never {
    if (isPrismaError(error, 'P2025')) {
      throw customerGroupError('CUSTOMER_GROUP_NOT_FOUND');
    }

    if (isPrismaError(error, 'P2002')) {
      throw customerGroupError('CUSTOMER_GROUP_CONFLICT');
    }

    throw error;
  }
}
