import { isPrismaError } from '../../../common/prisma-errors.js';
import { Injectable } from '@nestjs/common';
import { Prisma, type warehouses } from '../../../../generated/prisma/client.js';
import { conflict, notFound, serviceUnavailable } from '../../../common/http-errors.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { UpdateWarehouseDto } from './dto/update-warehouse.dto.js';
import { toWarehouseResponse } from './warehouse.mapper.js';
import type { WarehouseResponse } from './warehouse-response.interface.js';

@Injectable()
export class WarehouseService {
  constructor(private readonly prisma: PrismaService) {}

  // Accept a transaction client so future receipt/delivery operations can resolve
  // the warehouse inside the same transaction as their inventory changes.
  async getDefault(client: Prisma.TransactionClient = this.prisma): Promise<warehouses> {
    const active = await client.warehouses.findMany({ where: { status: 'ACTIVE' }, take: 2 });

    if (active.length > 1) {
      throw conflict(
        'WAREHOUSE_AMBIGUOUS',
        'Multiple active warehouses are configured; keep exactly one active warehouse',
      );
    }

    if (active[0]) {
      return active[0];
    }

    // Permit managing the sole inactive warehouse, including reactivation.
    const existing = await client.warehouses.findMany({ take: 2 });

    if (existing.length === 0) {
      throw serviceUnavailable(
        'WAREHOUSE_NOT_CONFIGURED',
        'No default warehouse is configured; configure a warehouse before continuing',
      );
    }

    if (existing.length > 1) {
      throw conflict(
        'WAREHOUSE_AMBIGUOUS',
        'No active warehouse can be selected from multiple configured warehouses',
      );
    }

    return existing[0]!;
  }

  async getActive(client: Prisma.TransactionClient = this.prisma): Promise<warehouses> {
    const warehouse = await this.getDefault(client);

    if (warehouse.status !== 'ACTIVE') {
      throw conflict(
        'WAREHOUSE_INACTIVE',
        'The default warehouse is inactive; activate it before processing stock',
      );
    }

    return warehouse;
  }

  async get(): Promise<WarehouseResponse> {
    return toWarehouseResponse(await this.getDefault());
  }

  async update(dto: UpdateWarehouseDto): Promise<WarehouseResponse> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const warehouse = await this.getDefault(tx);

          if (dto.status === 'INACTIVE' && (await tx.warehouses.count()) > 1) {
            throw conflict(
              'WAREHOUSE_AMBIGUOUS',
              'Cannot deactivate the default warehouse while other warehouses exist; resolve the warehouse configuration first',
            );
          }

          const row = await tx.warehouses.update({
            where: { id: warehouse.id },
            data: {
              ...(dto.code !== undefined ? { code: dto.code } : {}),
              ...(dto.name !== undefined ? { name: dto.name } : {}),
              ...(dto.address !== undefined ? { address: dto.address } : {}),
              ...(dto.status !== undefined ? { status: dto.status } : {}),
            },
          });

          return toWarehouseResponse(row);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (isPrismaError(error)) {
        if (error.code === 'P2002') {
          throw conflict('WAREHOUSE_CODE_TAKEN', 'Warehouse code already exists');
        }

        if (error.code === 'P2025') {
          throw notFound('WAREHOUSE_NOT_FOUND', 'Warehouse no longer exists');
        }

        if (error.code === 'P2034') {
          throw conflict(
            'WAREHOUSE_CONFIGURATION_CHANGED',
            'Warehouse configuration changed concurrently; reload and retry',
          );
        }
      }

      throw error;
    }
  }
}
