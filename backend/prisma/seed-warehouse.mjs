import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../dist/generated/prisma/client.js';

function required(name, maxLength) {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(name + ' is required');
  }

  if (maxLength && [...value].length > maxLength) {
    throw new Error(name + ' exceeds ' + maxLength + ' characters');
  }

  return value;
}

const databaseUrl = required('DATABASE_URL');
const data = {
  code: required('WAREHOUSE_CODE', 30),
  name: required('WAREHOUSE_NAME', 150),
  address: required('WAREHOUSE_ADDRESS'),
};
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

try {
  await prisma.$transaction(async (tx) => {
    // Serialize bootstrap runs; API PATCH operations also acquire a conflicting
    // table lock when updating, so setup cannot create another default midway.
    await tx.$executeRaw`LOCK TABLE warehouses IN SHARE ROW EXCLUSIVE MODE`;
    const existing = await tx.warehouses.findMany({ take: 2 });

    if (existing.length === 1 && existing[0].code.toLowerCase() === data.code.toLowerCase()) {
      console.log(
        'Warehouse seed skipped: warehouse already exists; use PATCH /api/v1/warehouse to update it',
      );

      return;
    }

    if (existing.length) {
      throw new Error(
        'Warehouse data already exists; resolve the default warehouse configuration before seeding',
      );
    }

    await tx.warehouses.create({ data });
    console.log('Default warehouse created');
  });
} finally {
  await prisma.$disconnect();
}
