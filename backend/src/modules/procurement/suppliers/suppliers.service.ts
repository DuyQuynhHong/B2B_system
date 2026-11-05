import { isPrismaError, prismaErrorConstraint } from '../../../common/prisma-errors.js';
import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { conflict, notFound } from '../../../common/http-errors.js';
import { PaginatedResult, paginate } from '../../../common/paginated-result.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { CreateSupplierDto } from './dto/create-supplier.dto.js';
import { ListSuppliersQueryDto } from './dto/list-suppliers-query.dto.js';
import { UpdateSupplierDto } from './dto/update-supplier.dto.js';
import { toSupplierResponse } from './supplier.mapper.js';
import type { SupplierResponse } from './supplier-response.interface.js';
import { SupplierStatus } from './supplier-status.enum.js';

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListSuppliersQueryDto): Promise<PaginatedResult<SupplierResponse>> {
    const where: Prisma.suppliersWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.keyword
        ? {
            OR: [
              { code: { contains: query.keyword, mode: 'insensitive' } },
              { name: { contains: query.keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.suppliers.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.suppliers.count({ where }),
    ]);

    return paginate(rows.map(toSupplierResponse), total, query.page, query.limit);
  }

  async get(id: string): Promise<SupplierResponse> {
    const row = await this.prisma.suppliers.findUnique({ where: { id } });

    if (!row) {
      throw notFound('SUPPLIER_NOT_FOUND', 'Supplier not found');
    }

    return toSupplierResponse(row);
  }

  async create(dto: CreateSupplierDto): Promise<SupplierResponse> {
    try {
      const row = await this.prisma.suppliers.create({
        data: {
          code: dto.code,
          name: dto.name,
          tax_code: dto.taxCode ?? null,
          email: dto.email ?? null,
          phone: dto.phone ?? null,
          address: dto.address ?? null,
        },
      });

      return toSupplierResponse(row);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  async update(id: string, dto: UpdateSupplierDto): Promise<SupplierResponse> {
    try {
      const row = await this.prisma.suppliers.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.taxCode !== undefined ? { tax_code: dto.taxCode } : {}),
          ...(dto.email !== undefined ? { email: dto.email } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
          ...(dto.address !== undefined ? { address: dto.address } : {}),
        },
      });

      return toSupplierResponse(row);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  async setStatus(id: string, status: SupplierStatus): Promise<SupplierResponse> {
    try {
      const row = await this.prisma.suppliers.update({ where: { id }, data: { status } });

      return toSupplierResponse(row);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  private rethrowWriteError(error: unknown): never {
    if (isPrismaError(error)) {
      if (error.code === 'P2025') {
        throw notFound('SUPPLIER_NOT_FOUND', 'Supplier not found');
      }

      if (error.code === 'P2002') {
        const target = prismaErrorConstraint(error);

        if (target.includes('tax_code')) {
          throw conflict('SUPPLIER_TAX_CODE_TAKEN', 'Supplier tax code already exists');
        }

        if (target.includes('code')) {
          throw conflict('SUPPLIER_CODE_TAKEN', 'Supplier code already exists');
        }

        throw conflict('SUPPLIER_ALREADY_EXISTS', 'Supplier unique field already exists');
      }
    }

    throw error;
  }
}
