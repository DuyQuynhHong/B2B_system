import type { customer_addresses } from '../../../../generated/prisma/client.js';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import { CreateAddressDto, UpdateAddressDto } from '../shared/crm-base.dto.js';
import { isPrismaError } from '../../../common/prisma-errors.js';
import { addressError } from './addresses.errors.js';

const mapAddress = (row: customer_addresses) => ({
  id: row.id,
  customerId: row.customer_id,
  address: row.address,
  province: row.province,
  district: row.district,
  ward: row.ward,
  isDefault: row.is_default,
});

@Injectable()
export class AddressesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async customerExists(id: string) {
    return Boolean(
      await this.prisma.customers.findUnique({
        where: { id },
        select: { id: true },
      }),
    );
  }

  async findByCustomer(customerId: string) {
    return (
      await this.prisma.customer_addresses.findMany({
        where: { customer_id: customerId, deleted_at: null },
        orderBy: [{ is_default: 'desc' }, { id: 'asc' }],
      })
    ).map(mapAddress);
  }

  async create(customerId: string, dto: CreateAddressDto) {
    try {
      return mapAddress(
        await this.prisma.$transaction(async (tx) => {
          if (dto.isDefault) {
            await tx.customer_addresses.updateMany({
              where: { customer_id: customerId, is_default: true, deleted_at: null },
              data: { is_default: false },
            });
          }

          return tx.customer_addresses.create({
            data: {
              customer_id: customerId,
              address: dto.address,
              province: dto.province ?? null,
              district: dto.district ?? null,
              ward: dto.ward ?? null,
              is_default: dto.isDefault ?? false,
            },
          });
        }),
      );
    } catch (e) {
      this.rethrow(e);
    }
  }

  async update(customerId: string, id: string, dto: UpdateAddressDto) {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        if (
          !(await tx.customer_addresses.findFirst({
            where: { id, customer_id: customerId, deleted_at: null },
            select: { id: true },
          }))
        ) {
          return null;
        }

        if (dto.isDefault) {
          await tx.customer_addresses.updateMany({
            where: { customer_id: customerId, is_default: true, deleted_at: null, id: { not: id } },
            data: { is_default: false },
          });
        }

        return tx.customer_addresses.update({
          where: { id, customer_id: customerId, deleted_at: null },
          data: {
            ...(dto.address !== undefined ? { address: dto.address } : {}),
            ...(dto.province !== undefined ? { province: dto.province } : {}),
            ...(dto.district !== undefined ? { district: dto.district } : {}),
            ...(dto.ward !== undefined ? { ward: dto.ward } : {}),
            ...(dto.isDefault !== undefined ? { is_default: dto.isDefault } : {}),
          },
        });
      });

      return row ? mapAddress(row) : null;
    } catch (e) {
      this.rethrow(e);
    }
  }

  async remove(customerId: string, id: string) {
    try {
      const result = await this.prisma.customer_addresses.updateMany({
        where: { id, customer_id: customerId, deleted_at: null },
        data: { deleted_at: new Date(), is_default: false },
      });

      return result.count > 0;
    } catch (e) {
      this.rethrow(e);
    }
  }

  private rethrow(error: unknown): never {
    if (isPrismaError(error, 'P2025')) {
      throw addressError('ADDRESS_NOT_FOUND');
    }

    if (isPrismaError(error, 'P2002')) {
      throw addressError('ADDRESS_CONFLICT');
    }

    if (isPrismaError(error, 'P2003')) {
      throw addressError('CUSTOMER_NOT_FOUND');
    }

    if (isPrismaError(error, 'P2034')) {
      throw addressError('ADDRESS_CONCURRENT_MODIFICATION');
    }

    throw error;
  }
}
