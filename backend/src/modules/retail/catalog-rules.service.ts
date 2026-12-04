import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  BRANCH_ROLES,
  isLocationManagerRole,
  LOCATION_MANAGER_ROLES,
  RESERVED_ROLE_CODES,
} from '../../common/authorization/permissions.js';
import { conflict, forbidden } from '../../common/http-errors.js';
import { assignedLocation } from '../identity/auth.types.js';
import { PasswordService } from '../identity/password.service.js';
import { MODEL_METADATA } from './model-metadata.js';
import { RESOURCES } from './resources.js';
import { RetailCore } from './retail-core.service.js';
import type { Input, Principal, Row, Transaction } from './retail.types.js';
import { decimal, invalid, positive, text, validate } from './retail.validation.js';

@Injectable()
export class CatalogRules {
  constructor(
    private readonly core: RetailCore,
    private readonly passwords: PasswordService,
  ) {}

  catalogStatusForSave(
    model: 'Product' | 'Combo',
    status: unknown,
    currentStatus: unknown,
    principal: Principal,
  ): Input {
    if (status === undefined) {
      return {};
    }

    const data = validate(model, { status }, ['status'], ['status']);
    const permission = model === 'Product' ? 'products.status' : 'combos.status';

    if (status !== currentStatus && !principal.permissions.includes(permission)) {
      throw forbidden('PERMISSION_DENIED', 'Bạn không có quyền đổi trạng thái hàng hóa.');
    }

    return data;
  }

  async create(module: string, body: Input, principal: Principal, transaction: Transaction) {
    const resource = RESOURCES[module]!;
    const model = resource.model;
    const input = { ...body };
    let passwordHash: string | undefined;

    if (model === 'User') {
      passwordHash = await this.passwords.hash(this.password(input.password));
      delete input.password;
    }

    const data = validate(model, input, resource.fields, resource.required);

    if (MODEL_METADATA[model]!.fields.code && !data.code) {
      data.code = `${model.slice(0, 6).toUpperCase()}_${randomUUID().slice(0, 8).toUpperCase()}`;
    }

    if (model === 'Role' && RESERVED_ROLE_CODES.includes(String(data.code).toUpperCase())) {
      throw forbidden('RESERVED_ROLE', 'This role code is reserved');
    }

    if (model === 'User') {
      if (!/^[a-z0-9][a-z0-9._-]{2,99}$/.test(String(data.username))) {
        invalid(
          'username must contain 3 to 100 lowercase letters, numbers, dot, underscore or hyphen',
        );
      }

      data.passwordHash = passwordHash;

      if (principal.branchId) {
        data.branchId = data.branchId ?? principal.branchId;
      }

      await this.grantRole(text(data, 'roleId'), principal, transaction);
    }

    await this.core.quota(model, principal, transaction);
    await this.core.references(model, data, principal, transaction);
    await this.validateCombined(model, data, principal, transaction);

    const location = assignedLocation(principal);
    const ownership =
      model === 'Customer' && location?.kind === 'branches' ? { homeBranchId: location.id } : {};

    return this.core.safe(
      await this.core
        .model(model, transaction)
        .create({ data: { ...data, ...ownership, businessId: principal.businessId } }),
    );
  }

  promotionDiscount(
    promotion: Row,
    subtotal: ReturnType<typeof decimal>,
    orderSubtotal = subtotal,
  ) {
    if (
      promotion.status !== 'ACTIVE' ||
      new Date(String(promotion.startAt)) > new Date() ||
      new Date(String(promotion.endAt)) <= new Date() ||
      orderSubtotal.lt(decimal(promotion.minOrderAmount))
    ) {
      throw conflict(
        'PROMOTION_UNAVAILABLE',
        'Promotion is inactive, expired or below the minimum order value',
      );
    }

    let amount =
      promotion.discountType === 'PERCENTAGE'
        ? subtotal.mul(decimal(promotion.discountValue)).div(100)
        : decimal(promotion.discountValue);

    if (promotion.maxDiscountAmount !== null && promotion.maxDiscountAmount !== undefined) {
      const maximum = decimal(promotion.maxDiscountAmount);

      amount = amount.gt(maximum) ? maximum : amount;
    }

    return amount.gt(subtotal) ? subtotal : amount.toDecimalPlaces(4);
  }

  async assertPromotionBranch(promotion: Row, branchId: string, transaction: Transaction) {
    if (promotion.branchId && promotion.branchId !== branchId) {
      throw conflict('PROMOTION_BRANCH_MISMATCH', 'Promotion is not available for this branch');
    }

    const branchCount = await transaction.promotionBranch.count({
      where: { businessId: promotion.businessId as string, promotionId: promotion.id as string },
    });

    if (!branchCount) {
      return;
    }

    const allowed = await transaction.promotionBranch.count({
      where: {
        businessId: promotion.businessId as string,
        promotionId: promotion.id as string,
        branchId,
      },
    });

    if (!allowed) {
      throw conflict('PROMOTION_BRANCH_MISMATCH', 'Promotion is not available for this branch');
    }
  }

  async comboItem(comboId: string, body: Input, principal: Principal, transaction: Transaction) {
    const data = validate('ComboItem', body, ['productId', 'quantity'], ['productId', 'quantity']);

    this.validateComboQuantity(data.quantity);
    await this.core.reference('Product', data.productId, principal, transaction);

    return this.core
      .model('ComboItem', transaction)
      .create({ data: { ...data, comboId, businessId: principal.businessId } });
  }

  validateComboQuantity(quantity: unknown) {
    if (positive(quantity, 'quantity').decimalPlaces() > 3) {
      invalid('quantity must have at most three decimal places');
    }
  }

  mutableRole(role: Row) {
    if (role.isSystem || role.code === 'MANAGER') {
      throw forbidden('SYSTEM_ROLE_IMMUTABLE', 'System role templates cannot be edited');
    }
  }

  async grantRole(roleId: string, principal: Principal, transaction: Transaction) {
    const role = await this.core.reference('Role', roleId, principal, transaction);

    if (role.status !== 'ACTIVE') {
      throw conflict('ROLE_INACTIVE', 'Hãy chọn một vai trò đang hoạt động.');
    }

    if (isLocationManagerRole(role.code)) {
      throw forbidden(
        'LOCATION_MANAGER_ASSIGNMENT_REQUIRED',
        'Hãy dùng chức năng đổi quản lý để gán vai trò này.',
      );
    }

    const permissions = await transaction.rolePermission.findMany({
      where: { businessId: principal.businessId, roleId },
      include: { permissions: true },
    });

    const actor = await transaction.user.findUniqueOrThrow({
      where: { id: principal.userId },
      include: { roles: true },
    });

    if (
      permissions.some((entry) => !principal.permissions.includes(entry.permissions.code)) ||
      (role.code === 'MANAGER' && (principal.branchId || actor.roles.code !== 'MANAGER'))
    ) {
      throw forbidden('ROLE_ESCALATION', 'Cannot assign a role above your own scope');
    }
  }

  async manageUser(user: Row, principal: Principal, transaction: Transaction) {
    const role = await transaction.role.findFirstOrThrow({
      where: { businessId: principal.businessId, id: text(user, 'roleId') },
      include: { rolePermissions: { include: { permissions: true } } },
    });

    if (role.code === 'MANAGER' && !principal.isBusinessManager) {
      throw forbidden('MANAGER_PROTECTED', 'Only a manager may manage another manager');
    }

    if (
      !principal.isBusinessManager &&
      role.rolePermissions.some(
        ({ permissions }) => !principal.permissions.includes(permissions.code),
      )
    ) {
      throw forbidden('USER_SCOPE', 'Không thể quản lý tài khoản có quyền ngoài phạm vi của bạn.');
    }

    if (
      isLocationManagerRole(role.code) &&
      (principal.branchId || principal.managedLocation || principal.workLocation)
    ) {
      throw forbidden(
        'MANAGER_PROTECTED',
        'Chỉ tài khoản toàn chuỗi được cập nhật quản lý địa điểm.',
      );
    }
  }

  async protectLastManager(user: Row, principal: Principal, transaction: Transaction) {
    const count = await transaction.user.count({
      where: {
        businessId: principal.businessId,
        status: 'ACTIVE',
        roles: { code: 'MANAGER', isSystem: true },
      },
    });
    const role = await transaction.role.findUniqueOrThrow({ where: { id: text(user, 'roleId') } });

    if (role.code === 'MANAGER' && user.status === 'ACTIVE' && count <= 1) {
      throw conflict('LAST_MANAGER', 'The last active manager cannot be disabled or reassigned');
    }
  }

  async revoke(userId: string, principal: Principal, transaction: Transaction) {
    await transaction.authSession.updateMany({
      where: { businessId: principal.businessId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await transaction.passwordResetToken.updateMany({
      where: { businessId: principal.businessId, userId, usedAt: null },
      data: { usedAt: new Date() },
    });
  }

  password(value: unknown) {
    return typeof value === 'string' && value.length >= 12 && value.length <= 128
      ? value
      : invalid('password/newPassword must contain 12 to 128 characters');
  }

  async validateCombined(
    model: string,
    data: Input,
    principal: Principal,
    transaction: Transaction,
  ) {
    if ((model === 'Branch' || model === 'Warehouse') && data.defaultDamagedWarehouseId) {
      const target = await this.core.reference(
        'Warehouse',
        data.defaultDamagedWarehouseId,
        { ...principal, branchId: null },
        transaction,
      );
      const branchId = model === 'Branch' ? data.id : data.branchId;

      if (
        !target.isDamagedWarehouse ||
        target.id === data.id ||
        (target.branchId && target.branchId !== branchId)
      ) {
        invalid(
          'Kho hàng hỏng mặc định phải đang hoạt động, khác kho hiện tại và thuộc cùng chi nhánh hoặc toàn chuỗi.',
        );
      }
    }

    if (model === 'Warehouse' && typeof data.id === 'string') {
      const warehouseId = data.id;

      if (data.status === 'INACTIVE' || data.isDamagedWarehouse) {
        const reserved = await transaction.inventory.count({
          where: { businessId: principal.businessId, warehouseId, reservedQuantity: { gt: 0 } },
        });

        if (reserved) {
          throw conflict('WAREHOUSE_HAS_RESERVATIONS', 'Kho còn hàng đang giữ cho đơn bán.');
        }
      }

      if (data.status === 'INACTIVE' || !data.isDamagedWarehouse) {
        const references = await Promise.all([
          transaction.branch.count({
            where: { businessId: principal.businessId, defaultDamagedWarehouseId: warehouseId },
          }),
          transaction.warehouse.count({
            where: { businessId: principal.businessId, defaultDamagedWarehouseId: warehouseId },
          }),
        ]);

        if (references.some((count) => count > 0)) {
          throw conflict(
            'WAREHOUSE_IS_DAMAGE_DEFAULT',
            'Hãy đổi thiết lập kho hàng hỏng mặc định trước khi tắt kho này.',
          );
        }
      }
    }

    if (model === 'Role' && RESERVED_ROLE_CODES.includes(String(data.code).toUpperCase())) {
      throw forbidden('RESERVED_ROLE', 'Default role codes cannot be assigned to custom roles');
    }

    if (model === 'User') {
      const role = await this.core.get('Role', text(data, 'roleId'), principal, transaction);
      const managementRole = data.managedBranchId
        ? LOCATION_MANAGER_ROLES.branches
        : data.managedWarehouseId
          ? LOCATION_MANAGER_ROLES.warehouses
          : null;

      if (
        (data.managedBranchId && data.managedBranchId !== data.branchId) ||
        (data.managedWarehouseId && data.managedWarehouseId !== data.warehouseId) ||
        (managementRole && role.code !== managementRole) ||
        (!managementRole && isLocationManagerRole(role.code))
      ) {
        throw conflict(
          'LOCATION_MANAGER_ASSIGNED',
          'Hãy đổi quản lý địa điểm trước khi chuyển nhân viên này.',
        );
      }

      if (
        role.isSystem &&
        BRANCH_ROLES.includes(String(role.code)) &&
        !data.branchId &&
        !(role.code === 'WAREHOUSE' && data.warehouseId)
      ) {
        invalid('This role requires an assigned branch');
      }

      if (role.code === 'MANAGER' && (data.branchId || data.warehouseId)) {
        invalid('Managers must have whole-chain scope');
      }

      const workLocation = assignedLocation(principal);

      if (
        workLocation?.kind === 'warehouses' &&
        (data.warehouseId !== workLocation.id || data.branchId)
      ) {
        throw forbidden('WAREHOUSE_SCOPE', 'Bạn chỉ được phân công nhân viên tại kho của mình.');
      }

      if (data.warehouseId) {
        const warehouse = await this.core.get(
          'Warehouse',
          text(data, 'warehouseId'),
          principal,
          transaction,
        );

        if (warehouse.branchId && data.branchId !== warehouse.branchId) {
          invalid('warehouseId must belong to the selected branch');
        }
      }
    }

    if (
      principal.branchId &&
      MODEL_METADATA[model]!.fields.branchId &&
      data.branchId !== principal.branchId
    ) {
      throw forbidden('BRANCH_SCOPE', 'Cannot write outside your branch');
    }

    if (model === 'Promotion') {
      if (
        new Date(String(data.endAt)) <= new Date(String(data.startAt)) ||
        (data.discountType === 'PERCENTAGE' && decimal(data.discountValue).gt(100))
      ) {
        invalid('Invalid promotion period or percentage');
      }

      const categories = (data.categoryIds as string[] | undefined) ?? [];
      const products = (data.productIds as string[] | undefined) ?? [];
      const hasCategories = Boolean(data.categoryId || categories.length);

      if (
        (data.scope === 'CATEGORY') !== hasCategories ||
        (data.scope === 'PRODUCT') !== Boolean(products.length)
      ) {
        invalid('Phạm vi khuyến mãi phải khớp với danh mục hoặc sản phẩm đã chọn.');
      }

      await Promise.all([
        ...categories.map((id) =>
          this.core.reference('ProductCategory', id, principal, transaction),
        ),
        ...products.map((id) => this.core.reference('Product', id, principal, transaction)),
      ]);
    }

    if (model === 'EmployeeSchedule') {
      const startsAt = new Date(String(data.startsAt));
      const endsAt = new Date(String(data.endsAt));

      if (endsAt <= startsAt) {
        invalid('endsAt must follow startsAt');
      }

      const overlapping = await transaction.employeeSchedule.count({
        where: {
          businessId: principal.businessId,
          userId: String(data.userId),
          status: { not: 'CANCELLED' },
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
          ...(data.id ? { id: { not: String(data.id) } } : {}),
        },
      });

      if (overlapping) {
        throw conflict('SCHEDULE_OVERLAP', 'Employee already has a schedule in this period');
      }
    }
  }
}
