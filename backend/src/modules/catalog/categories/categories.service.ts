import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PaginatedResult, paginate } from '../../../common/paginated-result.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { catalogError, isPrismaError } from '../shared/errors/catalog-errors.js';
import { CatalogListQueryDto } from '../shared/dto/catalog-list-query.dto.js';
import { CatalogStatus } from '../shared/enums/catalog-status.enum.js';
import { toCategoryResponse } from './category.mapper.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';
import type { CategoryResponse } from './interfaces/category-response.interface.js';

@Injectable()
export class ProductCategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: CatalogListQueryDto): Promise<PaginatedResult<CategoryResponse>> {
    const where: Prisma.product_categoriesWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.keyword ? { name: { contains: query.keyword, mode: 'insensitive' } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.product_categories.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.product_categories.count({ where }),
    ]);
    return paginate(rows.map(toCategoryResponse), total, query.page, query.limit);
  }

  async create(dto: CreateCategoryDto): Promise<CategoryResponse> {
    try {
      const row = await this.prisma.product_categories.create({
        data: { name: dto.name, description: dto.description ?? null },
      });
      return toCategoryResponse(row);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<CategoryResponse> {
    try {
      const row = await this.prisma.product_categories.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
        },
      });
      return toCategoryResponse(row);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  async setStatus(id: string, status: CatalogStatus): Promise<CategoryResponse> {
    try {
      const row = await this.prisma.product_categories.update({ where: { id }, data: { status } });
      return toCategoryResponse(row);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  private rethrowWriteError(error: unknown): never {
    if (isPrismaError(error, 'P2002')) {
      throw catalogError(HttpStatus.CONFLICT, 'CATEGORY_NAME_TAKEN', 'Category name already exists');
    }
    if (isPrismaError(error, 'P2025')) {
      throw catalogError(HttpStatus.NOT_FOUND, 'CATEGORY_NOT_FOUND', 'Category not found');
    }
    throw error;
  }
}
