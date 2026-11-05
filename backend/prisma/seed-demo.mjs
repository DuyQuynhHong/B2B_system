import { randomBytes, scrypt } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../dist/generated/prisma/client.js';
import { buildDemoData, DEMO_DATE, DEMO_USERS, demoId } from './demo-data.mjs';
import { verifyDemoData } from './demo-verify.mjs';

const checkOnly = process.argv.includes('--check');
const credentialsPath = new URL('../.env.demo', import.meta.url);

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required');
}

if (process.env.NODE_ENV === 'production') {
  throw new Error('Demo seeding/checking is intended for development databases');
}

const target = new URL(process.env.DATABASE_URL);

console.log(
  `Demo ${checkOnly ? 'verification' : 'seed'} target: ${target.hostname}:${target.port || 5432}${target.pathname}`,
);

let settings;

try {
  settings = await readFile(credentialsPath, 'utf8');
} catch (error) {
  if (error.code !== 'ENOENT') {
    throw error;
  }

  if (checkOnly) {
    throw new Error('Missing backend/.env.demo; seed the demo dataset first');
  }

  const password =
    process.env.DEMO_SEED_PASSWORD || `Demo!${randomBytes(18).toString('base64url')}7aA`;

  settings = `# Local demo credentials. Do not commit this file.\nDEMO_SEED_PASSWORD=${password}\nDEMO_SEED_DATE=${DEMO_DATE}\n`;
  await writeFile(credentialsPath, settings, { flag: 'wx', mode: 0o600 });
}

const password = /^DEMO_SEED_PASSWORD=(.+)$/m.exec(settings)?.[1]?.trim();
const anchor = /^DEMO_SEED_DATE=(.+)$/m.exec(settings)?.[1]?.trim() ?? DEMO_DATE;

if (
  !password ||
  password.length < 12 ||
  password.length > 128 ||
  !/[A-Z]/.test(password) ||
  !/[a-z]/.test(password) ||
  !/\d/.test(password)
) {
  throw new Error('DEMO_SEED_PASSWORD must meet the account password policy');
}

if (!checkOnly) {
  // Keep the user's .env intact. The demo startup command supplies missing local settings separately.
  let additionalSettings = '';

  if (
    (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) &&
    !/^JWT_SECRET=.+$/m.test(settings)
  ) {
    additionalSettings += `JWT_SECRET=${randomBytes(48).toString('base64url')}\n`;
  }

  if (!process.env.FRONTEND_URL && !/^FRONTEND_URL=.+$/m.test(settings)) {
    additionalSettings += 'FRONTEND_URL=http://localhost:5173\n';
  }

  if (additionalSettings) {
    await writeFile(credentialsPath, settings + additionalSettings, { mode: 0o600 });
  }
}

const hashPassword = () =>
  new Promise((resolve, reject) => {
    const salt = randomBytes(16);

    scrypt(password, salt, 64, (error, key) =>
      error
        ? reject(error)
        : resolve(`scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`),
    );
  });
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
// Parent tables precede dependent rows; no constraints are disabled during seeding.
const TABLES = [
  'users',
  'warehouses',
  'customer_groups',
  'positions',
  'customers',
  'customer_addresses',
  'customer_contacts',
  'suppliers',
  'product_categories',
  'products',
  'price_lists',
  'price_list_items',
  'discount_policies',
  'import_orders',
  'import_order_items',
  'product_receipts',
  'product_receipt_items',
  'sale_requests',
  'sale_request_items',
  'quotations',
  'quotation_items',
  'sales_orders',
  'sale_order_items',
  'deliveries',
  'delivery_items',
  'invoices',
  'invoice_items',
  'payments',
  'payment_allocations',
  'stock_reservations',
  'sale_returns',
  'sale_return_items',
  'stock_adjustments',
  'stock_adjustment_items',
  'approval_requests',
  'inventory_transactions',
  'inventory',
];

try {
  const passwordHashes = await Promise.all(DEMO_USERS.map(hashPassword));
  const result = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(726017235)`;
      const warehouses = await tx.warehouses.findMany();
      const active = warehouses.filter((row) => row.status === 'ACTIVE');

      if (active.length > 1 || (warehouses.length && active.length !== 1)) {
        throw new Error('Resolve the default warehouse configuration before seeding');
      }

      const warehouse = active[0];
      const ownWarehouse = warehouse?.id === demoId('warehouses:main');
      const plan = buildDemoData({
        passwordHashes,
        warehouse: ownWarehouse ? undefined : warehouse,
        anchor,
      });
      const expected = verifyDemoData(plan.data, plan.warehouse, anchor);
      const present = {};

      for (const table of TABLES) {
        const ids = (plan.data[table] ?? []).map((row) => row.id);

        present[table] = ids.length ? await tx[table].count({ where: { id: { in: ids } } }) : 0;
      }

      const existing = Object.values(present).reduce((a, b) => a + b, 0);

      if (existing && existing !== expected.records) {
        throw new Error(
          'Partial demo dataset detected. Existing data has been preserved; inspect before restoring missing records.',
        );
      }

      if (!existing && checkOnly) {
        throw new Error('Demo dataset has not been seeded');
      }

      if (!existing) {
        for (const table of TABLES) {
          if (plan.data[table]?.length) {
            await tx[table].createMany({ data: plan.data[table] });
          }
        }
      }

      const stored = {};

      for (const table of TABLES) {
        const ids = (plan.data[table] ?? []).map((row) => row.id);

        if (ids.length) {
          stored[table] = await tx[table].findMany({ where: { id: { in: ids } } });
        }
      }

      const summary = verifyDemoData(stored, warehouse ?? plan.warehouse, anchor);

      return {
        action: checkOnly
          ? 'verified'
          : existing
            ? 'already seeded; verified without rewriting records'
            : 'inserted and verified',
        ...summary,
        anchor,
        accounts: plan.accounts,
      };
    },
    { timeout: 120000, maxWait: 10000 },
  );

  console.log(JSON.stringify(result, null, 2));
  console.log(
    `Passwords: ${fileURLToPath(credentialsPath)} (DEMO_SEED_PASSWORD). Existing accounts/passwords are never overwritten.`,
  );
} finally {
  await prisma.$disconnect();
}
