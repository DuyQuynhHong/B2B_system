import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../dist/src/database/prisma.service.js';
import { DefaultRolesService } from '../dist/src/modules/identity/default-roles.service.js';
import { PasswordService } from '../dist/src/modules/identity/password.service.js';

const businessCode = 'DH_KIOT_DEMO';
const demoName = 'DH Kiot Demo';
const password = process.env.DEMO_PASSWORD;
const databaseUrl = URL.parse(process.env.DATABASE_URL ?? '');

if (
  process.env.NODE_ENV === 'production' ||
  !databaseUrl ||
  !['127.0.0.1', 'localhost', '[::1]'].includes(databaseUrl.hostname) ||
  !/^\/b2b_system(?:_test_[a-z0-9]+)?$/.test(databaseUrl.pathname) ||
  ![null, 'public'].includes(databaseUrl.searchParams.get('schema'))
) {
  throw new Error('Demo seed requires a local DH Kiot development or test database');
}

if (!password || password.length < 12 || password.length > 128) {
  throw new Error('Set DEMO_PASSWORD to a password between 12 and 128 characters');
}

const catalog = [
  {
    category: 'Đồ uống',
    brand: 'Mộc Nhiên',
    products: ['Nước suối', 'Trà đào', 'Trà xanh'],
    sizes: ['250 ml', '330 ml', '500 ml', '750 ml', '1 lít'],
    unit: 'chai',
  },
  {
    category: 'Thực phẩm khô',
    brand: 'Vị Việt',
    products: ['Gạo thơm', 'Gạo lứt', 'Đậu xanh'],
    sizes: ['250 g', '500 g', '1 kg', '2 kg', '5 kg'],
    unit: 'túi',
  },
  {
    category: 'Đồ ăn nhẹ',
    brand: 'An Nhiên',
    products: ['Bánh quy bơ', 'Bánh gạo', 'Hạt điều rang'],
    sizes: ['50 g', '100 g', '150 g', '200 g', '300 g'],
    unit: 'gói',
  },
  {
    category: 'Chăm sóc nhà cửa',
    brand: 'Nhà Sạch',
    products: ['Nước rửa chén', 'Nước lau sàn', 'Nước giặt'],
    sizes: ['250 ml', '500 ml', '750 ml', '1 lít', '2 lít'],
    unit: 'chai',
  },
  {
    category: 'Gia dụng',
    brand: 'DH Kiot Home',
    products: ['Hộp đựng thực phẩm', 'Bình nước', 'Hũ bảo quản'],
    sizes: ['250 ml', '400 ml', '600 ml', '800 ml', '1 lít'],
    unit: 'cái',
  },
];

const employees = [
  ['Nguyễn Minh An', 'MANAGER'],
  ['Trần Hoàng Anh', 'BRANCH_MANAGER', 0],
  ['Lê Quốc Bảo', 'BRANCH_MANAGER', 1],
  ['Phạm Gia Huy', 'WAREHOUSE_MANAGER'],
  ['Võ Khánh Linh', 'WAREHOUSE'],
  ['Đặng Nhật Nam', 'WAREHOUSE'],
  ['Bùi Ngọc Mai', 'WAREHOUSE'],
  ['Đỗ Thành Đạt', 'SALES', 0],
  ['Hồ Thùy Dương', 'SALES', 0],
  ['Ngô Đức Long', 'SALES', 0],
  ['Phan Anh Khoa', 'SALES', 0],
  ['Vũ Thanh Tâm', 'SALES', 1],
  ['Huỳnh Mỹ Hạnh', 'SALES', 1],
  ['Dương Quang Vinh', 'SALES', 1],
  ['Mai Thu Trang', 'SALES', 1],
];

const supplierNames = [
  'An Phú',
  'Bình Minh',
  'Đại Phát',
  'Đông Á',
  'Gia Hưng',
  'Hải Nam',
  'Hoàng Gia',
  'Hòa Bình',
  'Hữu Nghị',
  'Kim Long',
  'Minh Châu',
  'Nam Việt',
  'Ngọc Hà',
  'Phú Thịnh',
  'Quang Minh',
  'Sao Việt',
  'Tân Lộc',
  'Thành Công',
  'Thiên Phúc',
  'Việt An',
];
const serial = (number) => String(number).padStart(3, '0');

async function seedEmployees(transaction, businessId, branches, warehouse) {
  await new DefaultRolesService().provision(transaction, businessId);
  const roles = await transaction.role.findMany({
    where: { businessId },
    select: { code: true, id: true },
  });
  const roleIds = new Map(roles.map(({ code, id }) => [code, id]));
  const passwords = new PasswordService();
  const passwordHashes = [];

  for (const _employee of employees) {
    passwordHashes.push(await passwords.hash(password));
  }

  return transaction.user.createManyAndReturn({
    data: employees.map(([fullName, role, branch], index) => {
      const username = index === 0 ? 'dhkiot.manager' : `dhkiot.staff${serial(index)}`;
      const branchId = branches[branch]?.id;
      const atWarehouse = role === 'WAREHOUSE' || role === 'WAREHOUSE_MANAGER';
      const [firstName, ...lastName] = fullName.split(' ');

      return {
        businessId,
        username,
        fullName,
        firstName,
        lastName: lastName.join(' '),
        email: `${username}@example.test`,
        passwordHash: passwordHashes[index],
        roleId: roleIds.get(role),
        branchId,
        warehouseId: atWarehouse ? warehouse.id : undefined,
        managedBranchId: role === 'BRANCH_MANAGER' ? branchId : undefined,
        managedWarehouseId: role === 'WAREHOUSE_MANAGER' ? warehouse.id : undefined,
        roleBeforeManagementId: roleIds.get(
          { BRANCH_MANAGER: 'SALES', WAREHOUSE_MANAGER: 'WAREHOUSE' }[role],
        ),
      };
    }),
    select: { id: true, username: true },
  });
}

async function seedCatalog(transaction, businessId) {
  const products = [];
  let comboCount = 0;

  for (const group of catalog) {
    const category = await transaction.productCategory.create({
      data: { businessId, name: group.category },
    });
    const brand = await transaction.brand.create({ data: { businessId, name: group.brand } });
    const classification = { businessId, categoryId: category.id, brandId: brand.id };
    const rows = group.products.flatMap((name) => group.sizes.map((size) => `${name} ${size}`));
    const groupProducts = await transaction.product.createManyAndReturn({
      data: rows.map((name, index) => {
        const number = serial(products.length + index + 1);
        const purchasePrice = 7000 + index * 2500;

        return {
          ...classification,
          code: `SP-${number}`,
          sku: `SKU-${number}`,
          name,
          unit: group.unit,
          purchasePrice,
          sellingPrice: purchasePrice + 5000,
        };
      }),
      select: { id: true, code: true, name: true, purchasePrice: true, sellingPrice: true },
    });

    groupProducts.sort((first, second) => first.code.localeCompare(second.code));
    products.push(...groupProducts);

    for (let index = 0; index < 6; index += 1) {
      const first = groupProducts[index];
      const second = groupProducts[index + 6];

      comboCount += 1;
      const combo = await transaction.combo.create({
        data: {
          ...classification,
          code: `COMBO-${serial(comboCount)}`,
          name: `Combo ${first.name} và ${second.name}`,
          purchasePrice: first.purchasePrice.plus(second.purchasePrice),
          sellingPrice: first.sellingPrice.plus(second.sellingPrice).minus(2000),
        },
      });

      await transaction.comboItem.createMany({
        data: [first, second].map(({ id }) => ({
          businessId,
          comboId: combo.id,
          productId: id,
          quantity: 1,
        })),
      });
    }
  }

  return products;
}

const prisma = new PrismaService(new ConfigService({ DATABASE_URL: databaseUrl.href }));

try {
  const created = await prisma.$transaction(
    async (transaction) => {
      await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${businessCode}, 0))::text`;
      const previous = await transaction.business.findFirst({
        where: { code: { equals: businessCode, mode: 'insensitive' } },
        select: { id: true },
      });

      if (previous) {
        return false;
      }

      const plan = await transaction.subscriptionPlan.findUniqueOrThrow({
        where: { code: 'PRO_YEARLY' },
      });
      const { id: businessId } = await transaction.business.create({
        data: { code: businessCode, name: demoName },
      });
      const [main, second] = await transaction.branch.createManyAndReturn({
        data: [
          { businessId, code: 'MAIN', name: 'Chi nhánh Trung tâm' },
          { businessId, code: 'SECOND', name: 'Chi nhánh Phía Đông' },
        ],
      });
      const branches = [main, second].sort((first, next) => first.code.localeCompare(next.code));
      const warehouse = await transaction.warehouse.create({
        data: { businessId, code: 'MAIN', name: 'Kho trung tâm' },
      });

      await transaction.businessSetting.create({
        data: { businessId, defaultWarehouseId: warehouse.id },
      });

      const startAt = new Date();
      const endAt = new Date(startAt.getTime() + 365 * 86400000);

      await transaction.subscription.create({
        data: {
          businessId,
          planId: plan.id,
          startAt,
          endAt,
          status: 'ACTIVE',
          planSnapshot: {
            version: 1,
            code: plan.code,
            name: plan.name,
            currency: plan.currency,
            price: plan.price.toString(),
            billingCycle: plan.billingCycle,
            maxBranches: plan.maxBranches,
            maxWarehouses: plan.maxWarehouses,
            maxProducts: plan.maxProducts,
            maxEmployees: plan.maxEmployees,
            featureCodes: plan.featureCodes,
          },
        },
      });

      const staff = await seedEmployees(transaction, businessId, branches, warehouse);
      const manager = staff.find(({ username }) => username === 'dhkiot.manager');
      const products = await seedCatalog(transaction, businessId);
      const locations = [...branches, warehouse];
      const openingStock = await transaction.inventory.createManyAndReturn({
        data: locations.flatMap((location, position) =>
          products.map((product, index) => ({
            businessId,
            warehouseId: location.id,
            productId: product.id,
            averageCost: product.purchasePrice,
            quantity: (index * 7 + position * 13) % 64,
            reorderLevel: 5,
          })),
        ),
      });

      await transaction.inventoryTransaction.createMany({
        data: openingStock
          .filter(({ quantity }) => quantity.greaterThan(0))
          .map((stock) => ({
            businessId,
            warehouseId: stock.warehouseId,
            productId: stock.productId,
            createdBy: manager.id,
            type: 'ADJUSTMENT_IN',
            quantity: stock.quantity,
            unitCost: stock.averageCost,
            referenceType: 'DEMO_OPENING_STOCK',
            referenceId: stock.id,
            operationKey: `demo:opening-stock:${stock.id}`,
          })),
      });
      await transaction.supplier.createMany({
        data: supplierNames.map((name, index) => ({
          businessId,
          code: `NCC-${serial(index + 1)}`,
          name: `Nhà cung cấp ${name}`,
        })),
      });
      await transaction.customer.createMany({
        data: employees.slice(0, 12).map(([name], index) => ({
          businessId,
          code: `KH-${serial(index + 1)}`,
          name,
          homeBranchId: branches[index % branches.length].id,
        })),
      });

      return true;
    },
    { timeout: 120000 },
  );

  console.log(
    created
      ? 'Đã tạo DH Kiot Demo (DH_KIOT_DEMO). Tài khoản quản lý: dhkiot.manager.'
      : 'DH Kiot Demo đã tồn tại.',
  );
} finally {
  await prisma.$disconnect();
}
