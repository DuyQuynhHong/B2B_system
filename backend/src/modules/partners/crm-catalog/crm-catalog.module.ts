import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Prisma, type CrmCatalogKind } from '../../../../generated/prisma/client.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import { ListQueryDto } from '../../../common/dto/query.dto.js';
import { conflict, notFound } from '../../../common/http-errors.js';
import { paginate } from '../../../common/paginated-result.js';
import { trimInput } from '../../../common/request-validation.js';
import { assignedLocation, type AuthPrincipal } from '../../identity/auth.types.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Transaction } from '../../retail/retail.types.js';

class PositionDto {
  @Transform(trimInput)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;
}

class CustomerGroupDto extends PositionDto {
  @Transform(trimInput)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;
}

const catalogFields = { id: true, name: true, description: true } as const;

@Injectable()
export class CrmCatalogService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
  ) {}

  private visibleCustomers(principal: AuthPrincipal): Prisma.CustomerWhereInput {
    return {
      AND: [
        this.core.scope('Customer', principal),
        { code: { not: 'KH_VANGLAI' } },
        ...(assignedLocation(principal)?.kind === 'warehouses' ? [{ id: { in: [] } }] : []),
      ],
    };
  }

  private async requireGroup(tx: Transaction, businessId: string, id: string) {
    const group = await tx.crmCatalogEntry.findFirst({
      where: { businessId, id, kind: 'CUSTOMER_GROUP' },
      select: catalogFields,
    });

    if (!group) {
      throw notFound('CUSTOMER_GROUP_NOT_FOUND', 'Không tìm thấy nhóm khách hàng.');
    }

    return group;
  }

  async members(principal: AuthPrincipal, groupId: string, query: ListQueryDto) {
    const { members } = await this.memberPage(principal, groupId, query);

    return members;
  }

  memberPage(principal: AuthPrincipal, groupId: string, query: ListQueryDto) {
    const { page, limit, keyword } = query;
    const { businessId } = principal;
    const term = keyword?.trim();
    const where: Prisma.CustomerGroupMemberWhereInput = {
      businessId,
      groupId,
      customer: {
        AND: [
          this.visibleCustomers(principal),
          term
            ? {
                OR: [
                  { name: { contains: term, mode: 'insensitive' } },
                  { code: { contains: term, mode: 'insensitive' } },
                ],
              }
            : {},
        ],
      },
    };

    return this.transactions.run(principal, { query }, { write: false }, async (_, tx) => {
      const group = await this.requireGroup(tx, businessId, groupId);
      const total = await tx.customerGroupMember.count({ where });
      const rows = await tx.customerGroupMember.findMany({
        where,
        orderBy: [{ customer: { name: 'asc' } }, { customerId: 'asc' }],
        select: { customer: { select: { id: true, code: true, name: true } } },
        skip: (page - 1) * limit,
        take: limit,
      });

      return {
        group,
        members: paginate(
          rows.map(({ customer }) => customer),
          total,
          page,
          limit,
        ),
      };
    });
  }

  memberCounts(principal: AuthPrincipal, limit: number) {
    const where = { businessId: principal.businessId, kind: 'CUSTOMER_GROUP' as const };

    return this.transactions.run(principal, {}, { write: false }, async (_, tx) => {
      const total = await tx.crmCatalogEntry.count({ where });
      const groups = await tx.crmCatalogEntry.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: {
          name: true,
          _count: {
            select: { members: { where: { customer: this.visibleCustomers(principal) } } },
          },
        },
        take: limit,
      });

      return paginate(groups, total, 1, limit);
    });
  }

  setMembership(principal: AuthPrincipal, groupId: string, customerId: string, assigned: boolean) {
    const { businessId } = principal;
    const location = assignedLocation(principal);
    const key = { businessId, groupId, customerId };

    return this.transactions.run(
      principal,
      { params: { groupId, customerId } },
      {
        write: true,
        audit: {
          action: assigned ? 'crm.group.assign' : 'crm.group.remove',
          resource: 'CUSTOMER_GROUP',
        },
      },
      async (_, tx) => {
        await this.requireGroup(tx, businessId, groupId);
        const customer = await tx.customer.findFirst({
          where: {
            AND: [
              this.visibleCustomers(principal),
              {
                id: customerId,
                homeBranchId: location?.kind === 'branches' ? location.id : undefined,
              },
            ],
          },
          select: { id: true },
        });

        if (!customer) {
          throw notFound(
            'CUSTOMER_NOT_FOUND',
            'Không tìm thấy khách hàng trong phạm vi được phép quản lý.',
          );
        }

        if (assigned) {
          await tx.customerGroupMember.createMany({ data: [key], skipDuplicates: true });
        } else {
          await tx.customerGroupMember.deleteMany({ where: key });
        }

        return { assigned, groupId, customerId };
      },
    );
  }

  list(principal: AuthPrincipal, kind: CrmCatalogKind, query: ListQueryDto) {
    const { page, limit, keyword } = query;
    const where: Prisma.CrmCatalogEntryWhereInput = {
      businessId: principal.businessId,
      kind,
      name: keyword?.trim() ? { contains: keyword.trim(), mode: 'insensitive' } : undefined,
    };

    return this.transactions.run(principal, { query }, { write: false }, async (_, tx) => {
      const total = await tx.crmCatalogEntry.count({ where });
      const rows = await tx.crmCatalogEntry.findMany({
        where,
        select: catalogFields,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      });

      return paginate(rows, total, page, limit);
    });
  }

  save(principal: AuthPrincipal, kind: CrmCatalogKind, body: CustomerGroupDto, id?: string) {
    const scope = { businessId: principal.businessId, kind };
    const data = {
      name: body.name,
      nameKey: body.name.toLowerCase(),
      description: body.description,
    };

    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        audit: { action: id ? 'crm.catalog.update' : 'crm.catalog.create', resource: kind },
      },
      async (_, tx) => {
        try {
          if (!id) {
            return await tx.crmCatalogEntry.create({
              data: { ...scope, ...data },
              select: catalogFields,
            });
          }

          const rows = await tx.crmCatalogEntry.updateManyAndReturn({
            where: { ...scope, id },
            data,
            select: catalogFields,
          });

          if (!rows[0]) {
            throw notFound(
              kind === 'CUSTOMER_GROUP' ? 'CUSTOMER_GROUP_NOT_FOUND' : 'POSITION_NOT_FOUND',
              'Không tìm thấy danh mục trong doanh nghiệp.',
            );
          }

          return rows[0];
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            throw conflict(
              kind === 'CUSTOMER_GROUP' ? 'CUSTOMER_GROUP_CONFLICT' : 'POSITION_CONFLICT',
              'Tên này đã có trong danh mục.',
            );
          }

          throw error;
        }
      },
    );
  }
}

@ApiTags('CRM catalog')
@ApiBearerAuth()
@Controller()
class CrmCatalogController {
  constructor(private readonly service: CrmCatalogService) {}

  @Get('customer-groups')
  @RequirePermissions('customers.read')
  listGroups(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: ListQueryDto) {
    return this.service.list(principal, 'CUSTOMER_GROUP', query);
  }

  @Get('customer-groups/:id/members')
  @RequirePermissions('customers.read')
  listMembers(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListQueryDto,
  ) {
    return this.service.members(principal, id, query);
  }

  @Put('customer-groups/:id/members/:customerId')
  @RequirePermissions('customers.write')
  addMember(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('customerId', ParseUUIDPipe) customerId: string,
  ) {
    return this.service.setMembership(principal, id, customerId, true);
  }

  @Delete('customer-groups/:id/members/:customerId')
  @RequirePermissions('customers.write')
  removeMember(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('customerId', ParseUUIDPipe) customerId: string,
  ) {
    return this.service.setMembership(principal, id, customerId, false);
  }

  @Post('customer-groups')
  @RequirePermissions('customers.write')
  createGroup(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: CustomerGroupDto) {
    return this.service.save(principal, 'CUSTOMER_GROUP', body);
  }

  @Patch('customer-groups/:id')
  @RequirePermissions('customers.write')
  updateGroup(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CustomerGroupDto,
  ) {
    return this.service.save(principal, 'CUSTOMER_GROUP', body, id);
  }

  @Get('positions')
  @RequirePermissions('customers.read')
  listPositions(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: ListQueryDto) {
    return this.service.list(principal, 'POSITION', query);
  }

  @Post('positions')
  @RequirePermissions('customers.write')
  createPosition(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: PositionDto) {
    return this.service.save(principal, 'POSITION', body);
  }

  @Patch('positions/:id')
  @RequirePermissions('customers.write')
  updatePosition(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PositionDto,
  ) {
    return this.service.save(principal, 'POSITION', body, id);
  }
}

@Module({
  imports: [RetailSharedModule],
  controllers: [CrmCatalogController],
  providers: [CrmCatalogService],
  exports: [CrmCatalogService],
})
export class CrmCatalogModule {}
