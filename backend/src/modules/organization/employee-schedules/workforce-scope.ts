import type { Prisma } from '../../../../generated/prisma/client.js';
import { forbidden, notFound } from '../../../common/http-errors.js';
import {
  assignedLocation,
  isLocationScoped,
  type AuthPrincipal,
  type ManagedLocation,
} from '../../identity/auth.types.js';
import type { LocationDto } from './workforce.dto.js';

export type WorkLocation = Pick<ManagedLocation, 'kind' | 'id'>;

export const personSelect = { id: true, fullName: true } as const;

export function locationFields(location: WorkLocation) {
  return location.kind === 'branches'
    ? { branchId: location.id, warehouseId: null }
    : { branchId: null, warehouseId: location.id };
}

export function staffLocation(principal: AuthPrincipal) {
  const location =
    assignedLocation(principal) ??
    (principal.branchId
      ? { kind: 'branches' as const, id: principal.branchId }
      : principal.warehouseId
        ? { kind: 'warehouses' as const, id: principal.warehouseId }
        : undefined);

  if (!location) {
    throw forbidden('WORK_LOCATION_REQUIRED', 'Tài khoản cần được phân vào chi nhánh hoặc kho.');
  }

  return location;
}

export function canReadCompany(principal: AuthPrincipal) {
  return !isLocationScoped(principal) && principal.permissions.includes('employee-schedules.read');
}

export function managerLocation(principal: AuthPrincipal, selection: LocationDto, write = false) {
  const managed = principal.managedLocation;
  const matches = managed && managed.kind === selection.kind && managed.id === selection.locationId;

  if (!matches && (write || !canReadCompany(principal))) {
    throw forbidden('WORK_LOCATION_FORBIDDEN', 'Bạn chỉ có quyền tại địa điểm được giao quản lý.');
  }

  return { kind: selection.kind, id: selection.locationId };
}

export async function requireLocation(
  tx: Prisma.TransactionClient,
  businessId: string,
  location: WorkLocation,
) {
  const where = { businessId, id: location.id };
  const place =
    location.kind === 'branches'
      ? await tx.branch.findFirst({ where, select: { name: true } })
      : await tx.warehouse.findFirst({
          where: { ...where, branchId: null },
          select: { name: true },
        });

  if (!place) {
    throw notFound('WORK_LOCATION_NOT_FOUND', 'Không tìm thấy địa điểm làm việc.');
  }

  return place;
}

export function roster(tx: Prisma.TransactionClient, businessId: string, location: WorkLocation) {
  return tx.user.findMany({
    where: { businessId, ...employeeScope(location) },
    select: personSelect,
    orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
  });
}

export async function requireEmployee(
  tx: Prisma.TransactionClient,
  businessId: string,
  location: WorkLocation,
  id: string,
) {
  const employee = await tx.user.findFirst({
    where: { businessId, id, ...employeeScope(location) },
    select: personSelect,
  });

  if (!employee) {
    throw notFound('WORK_EMPLOYEE_NOT_FOUND', 'Nhân viên không còn làm việc tại địa điểm này.');
  }

  return employee;
}

function employeeScope(location: WorkLocation): Prisma.UserWhereInput {
  const staff = { status: 'ACTIVE' as const, managedBranchId: null, managedWarehouseId: null };
  const warehouseRole = { isSystem: true, code: 'WAREHOUSE' } as const;

  return location.kind === 'branches'
    ? {
        ...staff,
        branchId: location.id,
        OR: [
          { warehouseId: null },
          { warehouses: { is: { branchId: { not: null } } } },
          { roles: { is: { OR: [{ isSystem: false }, { code: { not: 'WAREHOUSE' } }] } } },
        ],
      }
    : {
        ...staff,
        warehouseId: location.id,
        OR: [{ branchId: null }, { roles: warehouseRole }],
      };
}
