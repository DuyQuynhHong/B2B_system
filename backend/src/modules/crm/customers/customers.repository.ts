import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { CreateCustomerDto, UpdateCustomerDto } from '../shared/crm-base.dto.js';
import { isPrismaError } from '../shared/crm-persistence-errors.js';
import { CustomerListQueryDto } from './customer-list-query.dto.js';
import { customerError } from './customers.errors.js';

const customerInclude = { customer_groups: true } as const;
const mapCustomer = (row: any) => ({
  id: row.id, code: row.code, name: row.name, taxCode: row.tax_code, email: row.email, phone: row.phone,
  status: row.status, customerGroup: row.customer_groups, createdAt: row.created_at, updatedAt: row.updated_at,
});

@Injectable()
export class CustomersRepository {
  constructor(private readonly prisma: PrismaService) { }

  async findPage(query: CustomerListQueryDto) {
    const where: Prisma.customersWhereInput = {
      ...(query.customerGroupId ? { customer_group_id: query.customerGroupId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.keyword ? {
        OR: [
          { code: { contains: query.keyword, mode: 'insensitive' } }, { name: { contains: query.keyword, mode: 'insensitive' } },
          { tax_code: { contains: query.keyword, mode: 'insensitive' } }, { email: { contains: query.keyword, mode: 'insensitive' } },
          { phone: { contains: query.keyword } },
        ]
      } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.customers.findMany({ where, include: customerInclude, orderBy: [{ name: 'asc' }, { id: 'asc' }], skip: (query.page - 1) * query.limit, take: query.limit }),
      this.prisma.customers.count({ where }),
    ]);
    return { rows: rows.map(mapCustomer), total };
  }

  async findDetail(id: string) {
    const row = await this.prisma.customers.findUnique({
      where: { id }, include: {
        ...customerInclude,
        customer_addresses: { where: { deleted_at: null }, orderBy: [{ is_default: 'desc' }, { id: 'asc' }] },
        customer_contacts: { where: { deleted_at: null }, include: { positions: true }, orderBy: [{ is_primary: 'desc' }, { name: 'asc' }, { id: 'asc' }] },
      }
    });
    if (!row) return null;
    return {
      ...mapCustomer(row),
      addresses: row.customer_addresses.map((a) => ({ id: a.id, customerId: a.customer_id, address: a.address, province: a.province, district: a.district, ward: a.ward, isDefault: a.is_default })),
      contacts: row.customer_contacts.map((c) => ({ id: c.id, customerId: c.customer_id, name: c.name, phone: c.phone, email: c.email, position: c.positions, isPrimary: c.is_primary })),
    };
  }

  async create(dto: CreateCustomerDto) {
    try {
      return mapCustomer(await this.prisma.customers.create({
        data: {
          code: dto.code, name: dto.name, tax_code: dto.taxCode ?? null, email: dto.email ?? null,
          phone: dto.phone ?? null, customer_group_id: dto.customerGroupId ?? null,
        }, include: customerInclude
      }));
    } catch (e) { this.rethrow(e); }
  }

  async update(id: string, dto: UpdateCustomerDto) {
    try {
      return mapCustomer(await this.prisma.customers.update({
        where: { id }, data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}), ...(dto.taxCode !== undefined ? { tax_code: dto.taxCode } : {}),
          ...(dto.email !== undefined ? { email: dto.email } : {}), ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
          ...(dto.customerGroupId !== undefined ? { customer_group_id: dto.customerGroupId } : {}),
        }, include: customerInclude
      }));
    } catch (e) { this.rethrow(e); }
  }

  async setStatus(id: string, status: 'ACTIVE' | 'INACTIVE') {
    try { return mapCustomer(await this.prisma.customers.update({ where: { id }, data: { status }, include: customerInclude })); }
    catch (e) { this.rethrow(e); }
  }

  async getReceivables(id: string) {
    if (!await this.prisma.customers.findUnique({ where: { id }, select: { id: true } })) return null;
    const orders = await this.prisma.sales_orders.findMany({
      where: { customer_id: id, status: { not: 'CANCELLED' } }, orderBy: [{ order_date: 'desc' }, { id: 'asc' }],
      include: { invoices: { where: { status: { not: 'VOID' } }, select: { paid_amount: true } } },
    });
    const now = new Date();
    let total = new Prisma.Decimal(0); let paid = new Prisma.Decimal(0); let overdue = new Prisma.Decimal(0);
    const summaries = orders.map((order) => {
      const orderPaid = order.invoices.reduce((sum, invoice) => sum.add(invoice.paid_amount), new Prisma.Decimal(0));
      const outstanding = Prisma.Decimal.max(order.total_amount.sub(orderPaid), 0);
      total = total.add(order.total_amount); paid = paid.add(orderPaid);
      if (order.payment_due_date && order.payment_due_date < now && outstanding.gt(0)) overdue = overdue.add(outstanding);
      return { id: order.id, code: order.code, totalAmount: order.total_amount.toFixed(4), paidAmount: orderPaid.toFixed(4), outstandingAmount: outstanding.toFixed(4), paymentDueDate: order.payment_due_date, paymentStatus: order.payment_status };
    });
    return { customerId: id, totalAmount: total.toFixed(4), paidAmount: paid.toFixed(4), outstandingAmount: Prisma.Decimal.max(total.sub(paid), 0).toFixed(4), overdueAmount: overdue.toFixed(4), orders: summaries };
  }

  private rethrow(error: unknown): never {
    if (isPrismaError(error, 'P2025')) throw customerError('CUSTOMER_NOT_FOUND');
    if (isPrismaError(error, 'P2002')) throw customerError('CUSTOMER_CONFLICT');
    if (isPrismaError(error, 'P2003')) throw customerError('CUSTOMER_GROUP_NOT_FOUND');
    throw error;
  }
}
