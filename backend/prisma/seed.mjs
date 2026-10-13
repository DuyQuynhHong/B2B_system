import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../dist/generated/prisma/client.js';
import { randomBytes, scrypt } from 'node:crypto';

const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
};

const hashPassword = (password) => new Promise((resolve, reject) => {
  const salt = randomBytes(16);
  scrypt(password, salt, 64, (error, key) => {
    if (error) reject(error);
    else resolve(`scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`);
  });
});

const databaseUrl = required('DATABASE_URL');
const username = required('ADMIN_USERNAME');
const password = required('ADMIN_PASSWORD');
const fullName = required('ADMIN_FULL_NAME');
const email = required('ADMIN_EMAIL');

if (password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
  throw new Error('ADMIN_PASSWORD must be at least 12 characters and include upper/lowercase letters and a number');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

try {
  const adminRole = await prisma.roles.upsert({
    where: { name: 'ADMIN' },
    update: {},
    create: { name: 'ADMIN', description: 'System administrator' },
  });
  for (const name of ['MANAGER', 'SALES', 'WAREHOUSE', 'ACCOUNTANT']) {
    await prisma.roles.upsert({ where: { name }, update: {}, create: { name } });
  }

  const existing = await prisma.users.findFirst({
    where: {
      OR: [
        { username: { equals: username } },
        { email: { equals: email, mode: 'insensitive' } },
      ]
    },
  });
  if (existing) {
    console.log(`ADMIN seed skipped: user ${existing.username} already exists`);
  } else {
    await prisma.users.create({
      data: {
        username,
        password_hash: await hashPassword(password),
        full_name: fullName,
        email: email.toLowerCase(),
        role_id: adminRole.id,
      },
    });
    console.log(`ADMIN user ${username} created`);
  }
} finally {
  await prisma.$disconnect();
}
