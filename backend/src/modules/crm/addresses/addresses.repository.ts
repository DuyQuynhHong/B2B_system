import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import { CreateAddressDto, UpdateAddressDto } from '../shared/crm-base.dto.js';
import { rethrowCrmWriteError } from '../shared/crm-persistence-errors.js';

const mapAddress = (row: any) => ({ id: row.id, customerId: row.customer_id, address: row.address, province: row.province, district: row.district, ward: row.ward, isDefault: row.is_default });

@Injectable()
export class AddressesRepository {
  constructor(private readonly prisma: PrismaService) { }
  async customerExists(id: string) {
    return Boolean(
      await this.prisma.customers.findUnique({
        where: { id },
        select: { id: true }
      }));
  }
  async findByCustomer(customerId: string) {
    return (
      await this.prisma.customer_addresses.findMany({
        where: { customer_id: customerId },
        orderBy: [{ is_default: 'desc' }, { id: 'asc' }]
      })).map(mapAddress);
  }
  async create(customerId: string, dto: CreateAddressDto) {
    try {
      return mapAddress(
        await this.prisma.$transaction(async (tx) => {
          if (dto.isDefault) await tx.customer_addresses.updateMany({
            where: { customer_id: customerId, is_default: true },
            data: { is_default: false }
          });
          return tx.customer_addresses.create({
            data: {
              customer_id: customerId, address: dto.address,
              province: dto.province ?? null,
              district: dto.district ?? null,
              ward: dto.ward ?? null,
              is_default: dto.isDefault ?? false
            }
          });
        }));
    } catch (e) { rethrowCrmWriteError(e, 'ADDRESS'); }
  }
  async update(customerId: string, id: string, dto: UpdateAddressDto) {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        if (!await tx.customer_addresses.findFirst({
          where: { id, customer_id: customerId },
          select: { id: true }
        })) return null;
        if (dto.isDefault) await tx.customer_addresses.updateMany({
          where: { customer_id: customerId, is_default: true, id: { not: id } },
          data: { is_default: false }
        });
        return tx.customer_addresses.update({
          where: { id }, data: {
            ...(dto.address !== undefined ? { address: dto.address } : {}), ...(dto.province !== undefined ? { province: dto.province } : {}),
            ...(dto.district !== undefined ? { district: dto.district } : {}), ...(dto.ward !== undefined ? { ward: dto.ward } : {}),
            ...(dto.isDefault !== undefined ? { is_default: dto.isDefault } : {}),
          }
        });
      });
      return row ? mapAddress(row) : null;
    } catch (e) { rethrowCrmWriteError(e, 'ADDRESS'); }
  }
  async remove(customerId: string, id: string) {
    if (!await this.prisma.customer_addresses.findFirst({
      where: { id, customer_id: customerId },
      select: { id: true }
    })) return false;
    try {
      await this.prisma.customer_addresses.delete({
        where: { id }
      }); return true;
    }
    catch (e) { rethrowCrmWriteError(e, 'ADDRESS'); }
  }
}
