import type { Prisma } from '../../../generated/prisma/client.js';
import { conflict } from '../../common/http-errors.js';
import type { Transaction } from './retail.types.js';

export function eligibleShippers(businessId: string, branchId: string): Prisma.UserWhereInput {
  return {
    businessId,
    branchId,
    status: 'ACTIVE',
    managedBranchId: null,
    managedWarehouseId: null,
    roles: {
      status: 'ACTIVE',
      code: { notIn: ['MANAGER', 'BRANCH_MANAGER', 'WAREHOUSE_MANAGER'] },
      rolePermissions: { some: { permissions: { code: 'deliveries.my' } } },
    },
  };
}

export async function requireEligibleShipper(
  transaction: Transaction,
  businessId: string,
  branchId: string,
  id: string,
) {
  const shipper = await transaction.user.findFirst({
    where: { ...eligibleShippers(businessId, branchId), id },
    select: { id: true },
  });

  if (!shipper) {
    throw conflict(
      'SHIPPER_NOT_ELIGIBLE',
      'Nhân viên phải đang hoạt động, có quyền Là shipper và được làm việc tại chi nhánh của đơn.',
    );
  }

  return shipper.id;
}
