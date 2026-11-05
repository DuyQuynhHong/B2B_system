import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PaginatedResult, paginate } from '../../../common/paginated-result.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { conflict, notFound } from '../../../common/http-errors.js';
import { isPrismaError } from '../../../common/prisma-errors.js';
import { CatalogStatus } from '../shared/enums/catalog-status.enum.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { ProductListQueryDto } from './dto/product-list-query.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import type { ProductResponse } from './interfaces/product-response.interface.js';
import { productWithCategory, toProductResponse } from './product.mapper.js';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  //@Todo: fix logic get price in product when has price-list
  async list(query: ProductListQueryDto): Promise<PaginatedResult<ProductResponse>> {
    const where: Prisma.productsWhereInput = {
      ...(query.categoryId ? { category_id: query.categoryId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.keyword
        ? {
            OR: [
              { name: { contains: query.keyword, mode: 'insensitive' } },
              { code: { contains: query.keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.products.findMany({
        where,
        include: productWithCategory,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.products.count({ where }),
    ]);

    return paginate(rows.map(toProductResponse), total, query.page, query.limit);
  }

  //@Todo: fix logic get price in product when has price-list
  async get(id: string): Promise<ProductResponse> {
    const row = await this.prisma.products.findUnique({
      where: { id },
      include: productWithCategory,
    });

    if (!row) {
      throw notFound('PRODUCT_NOT_FOUND', 'Product not found');
    }

    return toProductResponse(row);
  }

  async create(dto: CreateProductDto): Promise<ProductResponse> {
    await this.requireCategory(dto.categoryId);

    try {
      const row = await this.prisma.products.create({
        data: {
          code: dto.code,
          name: dto.name,
          category_id: dto.categoryId,
          unit: dto.unit,
          base_price: dto.basePrice,
          description: dto.description ?? null,
        },
        include: productWithCategory,
      });

      return toProductResponse(row);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  async update(id: string, dto: UpdateProductDto): Promise<ProductResponse> {
    if (dto.categoryId !== undefined) {
      await this.requireCategory(dto.categoryId);
    }

    try {
      const row = await this.prisma.products.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.categoryId !== undefined ? { category_id: dto.categoryId } : {}),
          ...(dto.unit !== undefined ? { unit: dto.unit } : {}),
          ...(dto.basePrice !== undefined ? { base_price: dto.basePrice } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
        },
        include: productWithCategory,
      });

      return toProductResponse(row);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  async setStatus(id: string, status: CatalogStatus): Promise<ProductResponse> {
    try {
      const row = await this.prisma.products.update({
        where: { id },
        data: { status },
        include: productWithCategory,
      });

      return toProductResponse(row);
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  private async requireCategory(id: string): Promise<void> {
    const category = await this.prisma.product_categories.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!category) {
      throw notFound('CATEGORY_NOT_FOUND', 'Category not found');
    }
  }

  private rethrowWriteError(error: unknown): never {
    if (isPrismaError(error, 'P2002')) {
      throw conflict('PRODUCT_CODE_TAKEN', 'Product code already exists');
    }

    if (isPrismaError(error, 'P2003')) {
      throw notFound('CATEGORY_NOT_FOUND', 'Category not found');
    }

    if (isPrismaError(error, 'P2025')) {
      throw notFound('PRODUCT_NOT_FOUND', 'Product not found');
    }

    throw error;
  }
}
