import type { Prisma } from '../../../../generated/prisma/client.js';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import { CreateContactDto, UpdateContactDto } from '../shared/crm-base.dto.js';
import { isPrismaError, prismaErrorConstraint } from '../../../common/prisma-errors.js';
import { contactError } from './contacts.errors.js';

const mapContact = (row: Prisma.customer_contactsGetPayload<{ include: { positions: true } }>) => ({
  id: row.id,
  customerId: row.customer_id,
  name: row.name,
  phone: row.phone,
  email: row.email,
  position: row.positions,
  isPrimary: row.is_primary,
});

@Injectable()
export class ContactsRepository {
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
      await this.prisma.customer_contacts.findMany({
        where: { customer_id: customerId, deleted_at: null },
        include: { positions: true },
        orderBy: [{ is_primary: 'desc' }, { name: 'asc' }, { id: 'asc' }],
      })
    ).map(mapContact);
  }

  async create(customerId: string, dto: CreateContactDto) {
    try {
      return mapContact(
        await this.prisma.$transaction(async (tx) => {
          if (dto.isPrimary) {
            await tx.customer_contacts.updateMany({
              where: { customer_id: customerId, is_primary: true, deleted_at: null },
              data: { is_primary: false },
            });
          }

          return tx.customer_contacts.create({
            data: {
              customer_id: customerId,
              name: dto.name,
              phone: dto.phone ?? null,
              email: dto.email ?? null,
              position_id: dto.positionId ?? null,
              is_primary: dto.isPrimary ?? false,
            },
            include: { positions: true },
          });
        }),
      );
    } catch (e) {
      this.rethrow(e);
    }
  }

  async update(customerId: string, id: string, dto: UpdateContactDto) {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        if (
          !(await tx.customer_contacts.findFirst({
            where: { id, customer_id: customerId, deleted_at: null },
            select: { id: true },
          }))
        ) {
          return null;
        }

        if (dto.isPrimary) {
          await tx.customer_contacts.updateMany({
            where: { customer_id: customerId, is_primary: true, deleted_at: null, id: { not: id } },
            data: { is_primary: false },
          });
        }

        return tx.customer_contacts.update({
          where: { id, customer_id: customerId, deleted_at: null },
          data: {
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
            ...(dto.email !== undefined ? { email: dto.email } : {}),
            ...(dto.positionId !== undefined ? { position_id: dto.positionId } : {}),
            ...(dto.isPrimary !== undefined ? { is_primary: dto.isPrimary } : {}),
          },
          include: { positions: true },
        });
      });

      return row ? mapContact(row) : null;
    } catch (e) {
      this.rethrow(e);
    }
  }

  async remove(customerId: string, id: string) {
    try {
      const result = await this.prisma.customer_contacts.updateMany({
        where: { id, customer_id: customerId, deleted_at: null },
        data: { deleted_at: new Date(), is_primary: false },
      });

      return result.count > 0;
    } catch (e) {
      this.rethrow(e);
    }
  }

  private rethrow(e: unknown): never {
    if (isPrismaError(e, 'P2025')) {
      throw contactError('CONTACT_NOT_FOUND');
    }

    if (isPrismaError(e, 'P2002')) {
      throw contactError('CONTACT_CONFLICT');
    }

    if (isPrismaError(e, 'P2003')) {
      const constraint = prismaErrorConstraint(e);

      if (constraint.includes('customer_id')) {
        throw contactError('CUSTOMER_NOT_FOUND');
      }

      if (constraint.includes('position_id')) {
        throw contactError('POSITION_NOT_FOUND');
      }

      throw contactError('CONTACT_REFERENCE_CHANGED');
    }

    if (isPrismaError(e, 'P2034')) {
      throw contactError('CONTACT_CONCURRENT_MODIFICATION');
    }

    throw e;
  }
}
