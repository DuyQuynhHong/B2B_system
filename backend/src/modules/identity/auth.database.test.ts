import 'reflect-metadata';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import {
  PaymentRequests,
  type CreatePaymentLinkRequest,
  type PaymentLinkStatus,
} from '@payos/node';
import { io } from 'socket.io-client';
import { AppModule } from '../../app.module.js';
import { ApiExceptionFilter } from '../../common/api-exception.filter.js';
import { PrismaService } from '../../database/prisma.service.js';
import { StaffWorkspaceService } from '../organization/employee-schedules/staff-workspace.service.js';
import { GoogleHolidayCalendar } from '../organization/holidays/google-holiday-calendar.service.js';
import { OrderWorkflow } from '../retail/order-workflow.service.js';
import { RetailCore } from '../retail/retail-core.service.js';
import { RetailTransactions } from '../retail/retail-transactions.service.js';
import { PosPayosGateway } from '../sales/pos/pos-payos.gateway.js';
import { PosPayosService } from '../sales/pos/pos-payos.service.js';
import { PosService } from '../sales/pos/pos.service.js';
import { PasswordResetDelivery } from './password-reset-delivery.service.js';
import { PasswordService } from './password.service.js';
import { GoogleIdentity } from './google-identity.service.js';
import { LoginOtpDelivery } from './login-otp-delivery.service.js';
import { tokenHash } from './session.service.js';

interface UserData {
  id: string;
  businessId: string;
  username: string;
  fullName: string;
  role: { id: string; code: string };
  business: { id: string; code: string; name: string };
  permissions: string[];
  managedLocation?: { kind: 'branches' | 'warehouses'; id: string; name: string };
  workLocation?: { kind: 'branches' | 'warehouses'; id: string; name: string };
}

interface AuthData {
  accessToken: string;
  refreshToken: string;
  user: UserData;
}

interface BusinessData {
  id: string;
  code: string;
  name: string;
  taxCode: string | null;
  bankAccountNumber: string | null;
}

function waitForSocketEvent<T>(socket: ReturnType<typeof io>, event: string) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`Timed out waiting for ${event}`));
    }, 5000);

    function onEvent(payload: T) {
      clearTimeout(timer);
      resolve(payload);
    }

    socket.once(event, onEvent);
  });
}

test('auth and business HTTP flows enforce tenant and session boundaries', async (context) => {
  const databaseUrl = process.env.DATABASE_URL;

  assert.ok(databaseUrl);
  const target = new URL(databaseUrl);

  assert.ok(['localhost', '127.0.0.1'].includes(target.hostname));
  assert.equal(target.port || '5432', '5432');
  assert.match(target.pathname, /^\/b2b_system(?:_test_[a-z0-9]+)?$/);
  const suffix = randomUUID().replaceAll('-', '').toUpperCase();
  const delivered: { email: string; token: string }[] = [];
  const loginCodes: { email: string; code: string }[] = [];
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PasswordResetDelivery)
    .useValue({
      assertAvailable() {},
      async send(email: string, token: string) {
        delivered.push({ email, token });
      },
    })
    .overrideProvider(GoogleIdentity)
    .useValue({ gmail: async () => `owner_${suffix}_owner@example.test`.toLowerCase() })
    .overrideProvider(GoogleHolidayCalendar)
    .useValue({
      async listVietnamHolidays(year: number) {
        return [{ name: 'Ngày lễ đồng bộ ' + suffix, holidayDate: new Date(Date.UTC(year, 0, 1)) }];
      },
    })
    .overrideProvider(LoginOtpDelivery)
    .useValue({
      settings: () => ({ secret: 'integration-test-secret-for-login-otp' }),
      async send(email: string, code: string) {
        loginCodes.push({ email, code });
      },
    })
    .compile();
  const app = module.createNestApplication({ logger: false });
  const prisma = module.get(PrismaService);
  let codeA = '';
  let codeB = '';
  const firstPassword = 'Initial password!123';
  const changedPassword = 'Changed password!456';
  const resetPassword = 'Reset password!789';
  let authA: AuthData;
  let authB: AuthData;

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter(app.get(HttpAdapterHost)));
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;
  const request = async <T = Record<string, unknown>>(
    path: string,
    options: { method?: string; token?: string; body?: unknown } = {},
  ) => {
    const response = await fetch(`${base}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    });
    const body = (await response.json()) as {
      success: boolean;
      data: T;
      code?: string;
      details?: string[];
    };

    return { status: response.status, body, cacheControl: response.headers.get('cache-control') };
  };
  const login = (username: string, password: string) =>
    request<AuthData>('/auth/login', {
      method: 'POST',
      body: { username, password },
    });
  const refresh = (refreshToken: string) =>
    request<AuthData>('/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
    });

  try {
    await context.test(
      'health is public; new protected routes deny anonymous requests',
      async () => {
        assert.equal((await request('/health')).status, 200);
        assert.equal((await request('/business')).status, 401);
        assert.equal((await request('/auth/me')).status, 401);
      },
    );
    await context.test(
      'registration creates atomic tenant defaults without leaking password hashes',
      async () => {
        const register = async (
          businessName: string,
          username = 'OWNER',
          email = `owner_${suffix}_${username.toLowerCase()}@example.test`,
        ) => {
          const registration = {
            businessName,
            fullName: 'Test owner',
            username,
            email,
            password: firstPassword,
          };
          const challenge = await request<AuthData & { challengeId: string }>(
            '/auth/register-business',
            {
              method: 'POST',
              body: registration,
            },
          );

          if (challenge.status !== 202) {
            return challenge;
          }

          assert.equal(challenge.body.data.accessToken, undefined);
          assert.equal(await prisma.user.count({ where: { email: email.toLowerCase() } }), 0);
          const otp = loginCodes.at(-1);

          assert.equal(otp?.email, email.toLowerCase());
          assert.ok(otp);
          const body = { registration, challengeId: challenge.body.data.challengeId };
          const invalid = await request('/auth/register/verify-otp', {
            method: 'POST',
            body: { ...body, code: otp.code === '000000' ? '111111' : '000000' },
          });

          assert.equal(invalid.status, 401);

          return request<AuthData>('/auth/register/verify-otp', {
            method: 'POST',
            body: { ...body, code: otp.code },
          });
        };
        const first = await register(`First business ${suffix}`);
        const second = await register(`Second business ${suffix}`, 'SECOND_OWNER');

        assert.equal(first.status, 201, JSON.stringify(first.body));
        assert.equal(second.status, 201, JSON.stringify(second.body));
        assert.equal(first.cacheControl, 'no-store');
        authA = first.body.data;
        authB = second.body.data;
        codeA = authA.user.business.code;
        codeB = authB.user.business.code;
        assert.equal(authA.user.username, 'owner');
        assert.match(codeA, /^BIZ_[A-F0-9]{16}$/);
        assert.match(codeB, /^BIZ_[A-F0-9]{16}$/);
        assert.notEqual(codeA, codeB);
        assert.equal(authA.user.role.code, 'MANAGER');
        assert.equal(JSON.stringify(first.body).includes('passwordHash'), false);
        assert.notEqual(authA.user.businessId, authB.user.businessId);
        const duplicateUsername = await register(`Duplicate username ${suffix}`);
        const duplicateEmail = await register(
          `Duplicate email ${suffix}`,
          'THIRD_OWNER',
          `owner_${suffix}_owner@example.test`,
        );

        assert.equal(duplicateUsername.status, 409);
        assert.equal(duplicateUsername.body.code, 'ACCOUNT_EXISTS');
        assert.equal(duplicateEmail.status, 409);
        assert.equal(duplicateEmail.body.code, 'ACCOUNT_EXISTS');
        assert.equal(await prisma.user.count({ where: { businessId: authA.user.businessId } }), 1);
        assert.equal(
          await prisma.subscription.count({ where: { businessId: authA.user.businessId } }),
          1,
        );
        const trial = await prisma.subscription.findFirstOrThrow({
          where: { businessId: authA.user.businessId, status: 'TRIAL' },
        });

        assert.equal(trial.endAt.getTime() - trial.startAt.getTime(), 7 * 86400000);
        const stored = await prisma.authSession.findUniqueOrThrow({
          where: { accessTokenHash: tokenHash(authA.accessToken) },
        });

        assert.notEqual(stored.accessTokenHash, authA.accessToken);
        assert.notEqual(stored.refreshTokenHash, authA.refreshToken);
      },
    );
    await context.test(
      'CRM catalogs and quotations isolate tenants and leave sales untouched',
      async () => {
        const {
          accessToken: token,
          user: { businessId },
        } = authA;
        const foreign = authB.accessToken;
        const branch = await prisma.branch.findFirstOrThrow({ where: { businessId } });
        const customer = await prisma.customer.create({
          data: { businessId, code: 'QUOTE-KH', name: 'Quote customer', homeBranchId: branch.id },
        });
        const product = await prisma.product.create({
          data: {
            businessId,
            code: 'QUOTE-SP',
            name: 'Quote product',
            unit: 'cái',
            sellingPrice: '18000',
          },
        });
        const before = await prisma.order.count({ where: { businessId } });
        const change = <T>(path: string, method: 'POST' | 'PATCH', body: object, actor = token) =>
          request<T>(path, { method, body, token: actor });
        const group = await change<{ id: string }>('/customer-groups', 'POST', {
          name: ' Đại lý ',
          description: 'Giá sỉ',
        });
        const position = await change<{ id: string }>('/positions', 'POST', {
          name: 'Quản lý thu mua',
        });

        assert.equal(group.status, 201, JSON.stringify(group.body));
        assert.equal(position.status, 201, JSON.stringify(position.body));
        assert.equal((await change('/customer-groups', 'POST', { name: 'ĐẠI LÝ' })).status, 409);
        assert.equal(
          (await change(`/positions/${group.body.data.id}`, 'PATCH', { name: 'Sai loại' })).status,
          404,
        );
        assert.equal(
          (
            await change(
              `/positions/${position.body.data.id}`,
              'PATCH',
              { name: 'Người mua' },
              foreign,
            )
          ).status,
          404,
        );
        const groups = await request<{ name: string }[]>(
          '/customer-groups?keyword=%C4%91%E1%BA%A1i',
          { token },
        );

        assert.deepEqual(
          groups.body.data.map((row) => row.name),
          ['Đại lý'],
        );

        const membersPath = `/customer-groups/${group.body.data.id}/members`;
        const memberPath = `${membersPath}/${customer.id}`;
        const member = (method: 'PUT' | 'DELETE', actor = token) =>
          request(memberPath, { method, token: actor });

        assert.equal((await member('PUT')).status, 200);
        assert.equal((await member('PUT')).status, 200);
        assert.equal((await member('PUT', foreign)).status, 404);
        assert.equal(
          (
            await request(`/customer-groups/${position.body.data.id}/members/${customer.id}`, {
              method: 'PUT',
              token,
            })
          ).status,
          404,
        );
        const members = await request<{ code: string }[]>(membersPath, { token });

        assert.deepEqual(
          members.body.data.map((row) => row.code),
          ['QUOTE-KH'],
        );
        assert.equal((await member('DELETE')).status, 200);
        assert.deepEqual((await request<unknown[]>(membersPath, { token })).body.data, []);
        assert.equal((await member('PUT')).status, 200);

        const draft = {
          branchId: branch.id,
          customerId: customer.id,
          validUntil: '2099-01-01',
          items: [{ productId: product.id, quantity: '2.5' }],
        };
        const created = await change<{ id: string; totalAmount: string; version: number }>(
          '/quotations',
          'POST',
          draft,
        );

        assert.equal(created.status, 201, JSON.stringify(created.body));
        assert.equal(created.body.data.totalAmount, '45000');
        const path = `/quotations/${created.body.data.id}`;

        assert.equal((await request(path, { token: foreign })).status, 404);
        assert.equal(
          (
            await change('/quotations', 'POST', {
              ...draft,
              items: [...draft.items, ...draft.items],
            })
          ).status,
          400,
        );

        const edited = await change<{ totalAmount: string; version: number }>(path, 'PATCH', {
          ...draft,
          version: created.body.data.version,
          items: [{ productId: product.id, quantity: '3', unitPrice: '20000' }],
        });

        assert.equal(edited.status, 200, JSON.stringify(edited.body));
        assert.equal(edited.body.data.totalAmount, '60000');
        assert.equal((await change(path, 'PATCH', { ...draft, version: 0 })).status, 409);
        const sent = await change<{ version: number; status: string }>(`${path}/status`, 'PATCH', {
          status: 'SENT',
          version: edited.body.data.version,
        });

        assert.equal(sent.body.data.status, 'SENT');
        assert.equal(
          (await change(path, 'PATCH', { ...draft, version: sent.body.data.version })).status,
          409,
        );
        const accepted = await change<{ status: string }>(`${path}/status`, 'PATCH', {
          status: 'ACCEPTED',
          version: sent.body.data.version,
        });

        assert.equal(accepted.body.data.status, 'ACCEPTED');
        const lookup = await request<{ code: string }>(path, { token });

        type Cursor = { groupId: string; page: number };
        type AttentionCursor = {
          asOf: string;
          locationId?: string;
          locationKind?: 'branches' | 'warehouses';
          kind?: 'quotations' | 'deliveries' | 'stock';
          page?: number;
        };
        const ask = (
          question: string,
          actor = token,
          groupMembers?: Cursor,
          attention?: AttentionCursor,
        ) =>
          change<{
            status: string;
            text: string;
            groupMembers?: Cursor;
            attention?: AttentionCursor;
            sources: { href: string }[];
          }>(
            '/management-assistant/questions',
            'POST',
            { question, groupMembers, attention },
            actor,
          );
        const quotationAnswer = await ask(`Chi tiết báo giá ${lookup.body.data.code}?`);

        assert.match(quotationAnswer.body.data.text, /Đã chấp nhận[\s\S]*60\.000[\s\S]*QUOTE-SP/);
        assert.equal(
          (await ask(`Báo giá ${lookup.body.data.code}?`, foreign)).body.data.status,
          'insufficient',
        );
        assert.match((await ask('Có bao nhiêu báo giá đã chấp nhận?')).body.data.text, /1 báo giá/);
        assert.match(
          (await ask('Có bao nhiêu nhóm khách hàng?')).body.data.text,
          /1 nhóm khách hàng/,
        );
        assert.match(
          (await ask('Có bao nhiêu nhóm khách hàng trong hệ thống?')).body.data.text,
          /1 nhóm khách hàng/,
        );
        assert.match((await ask('Liệt kê chức vụ liên hệ')).body.data.text, /Quản lý thu mua/);
        assert.match(
          (await ask('Nhóm khách hàng Đại lý có bao nhiêu khách?')).body.data.text,
          /1 khách hàng/,
        );
        assert.match(
          (await ask('Nhóm khách hàng "Đại lý" gồm những ai?')).body.data.text,
          /QUOTE-KH/,
        );
        assert.match(
          (await ask('Nhóm nào có bao nhiêu khách?')).body.data.text,
          /Đại lý: 1 khách hàng/,
        );
        assert.equal(
          (await ask('Nhóm khách hàng "Đại lý" gồm những ai?', foreign)).body.data.status,
          'insufficient',
        );
        const extraCustomers = await prisma.customer.createManyAndReturn({
          data: Array.from({ length: 11 }, (_, index) => {
            const serial = String(index + 1).padStart(2, '0');

            return {
              businessId,
              code: `MEMBER-${serial}`,
              name: `Member ${serial}`,
              homeBranchId: branch.id,
            };
          }),
          select: { id: true },
        });

        await prisma.customerGroupMember.createMany({
          data: extraCustomers.map(({ id }) => ({
            businessId,
            customerId: id,
            groupId: group.body.data.id,
          })),
        });
        const firstPage = (await ask('Nhóm Đại lý gồm ai?')).body.data;

        assert.match(firstPage.text, /khách 1–10 trên 12/);
        assert.doesNotMatch(firstPage.text, /MEMBER-11/);
        assert.deepEqual(firstPage.groupMembers, { groupId: group.body.data.id, page: 1 });
        const nextPage = (await ask('xem tiếp', token, firstPage.groupMembers)).body.data;

        assert.match(nextPage.text, /khách 11–12 trên 12[\s\S]*MEMBER-11[\s\S]*QUOTE-KH/);
        assert.doesNotMatch(nextPage.text, /MEMBER-01/);
        assert.match(
          (await ask('xem tiếp', token, nextPage.groupMembers)).body.data.text,
          /Đã xem hết danh sách nhóm Đại lý/,
        );
        assert.equal((await ask('xem tiếp')).body.data.status, 'insufficient');
        assert.equal(
          (await ask('xem tiếp', foreign, firstPage.groupMembers)).body.data.status,
          'insufficient',
        );
        await prisma.customer.deleteMany({
          where: { businessId, id: { in: extraCustomers.map(({ id }) => id) } },
        });
        assert.equal(await prisma.order.count({ where: { businessId } }), before);
        assert.equal(await prisma.stockReservation.count({ where: { businessId } }), 0);
        const removed = await request(`/customers/${customer.id}`, { method: 'DELETE', token });

        assert.equal(removed.status, 200, JSON.stringify(removed.body));
        assert.deepEqual((await request<unknown[]>(membersPath, { token })).body.data, []);
        const saved = await request<{ customerId: string | null; customerName: string }>(path, {
          token,
        });

        assert.equal(saved.body.data.customerId, null);
        assert.equal(saved.body.data.customerName, customer.name);
        const now = Date.now();
        const due = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
          new Date(now),
        );
        const attentionQuote = await prisma.quotation.create({
          data: {
            businessId,
            branchId: branch.id,
            customerId: null,
            customerName: 'Attention quote',
            createdBy: authA.user.id,
            code: 'BG-ATTENTION',
            validUntil: new Date(due),
            totalAmount: 25,
            status: 'SENT',
          },
        });
        const warehouse = await prisma.warehouse.findFirstOrThrow({
          where: { businessId, branchId: branch.id },
        });
        const inventory = await prisma.inventory.create({
          data: {
            businessId,
            warehouseId: warehouse.id,
            productId: product.id,
            quantity: 8,
            reservedQuantity: 5,
            reorderLevel: 3,
          },
        });
        const orders = await prisma.order.createManyAndReturn({
          data: [now - 60_000, now + 86_400_000].map((scheduled, index) => ({
            businessId,
            createdBy: authA.user.id,
            branchId: branch.id,
            warehouseId: warehouse.id,
            code: `ORDER-ATTENTION-${index}`,
            scheduledAt: new Date(scheduled),
            status: 'CONFIRMED',
          })),
          select: { id: true, code: true },
        });

        await prisma.delivery.createMany({
          data: orders.map((order) => ({
            businessId,
            orderId: order.id,
            code: 'SHIP-' + order.code,
            recipientName: 'Demo',
            recipientPhone: '0000000000',
            deliveryAddress: 'Demo',
          })),
        });
        const attention = (await ask('Hôm nay có việc gì cần xử lý?')).body.data;

        assert.equal(attention.status, 'answered');
        assert.match(attention.text, /Báo giá sắp hết hạn: 1[\s\S]*BG-ATTENTION/);
        assert.match(attention.text, /Vận đơn chậm: 1[\s\S]*SHIP-ORDER-ATTENTION-0/);
        assert.doesNotMatch(attention.text, /SHIP-ORDER-ATTENTION-1/);
        assert.match(attention.text, /1 lượt SKU[\s\S]*QUOTE-SP[\s\S]*còn 3, ngưỡng 3/);
        assert.deepEqual(
          attention.sources.map(({ href }) => href),
          ['/sales/quotations', '/fulfillment/deliveries', '/inventory/stock'],
        );
        const scoped = (await ask(`Hôm nay tại ${branch.name} có việc gì cần xử lý?`)).body.data;

        assert.equal(scoped.attention?.locationId, branch.id);
        const deliveryPage = (
          await ask('liệt kê các vận đơn chậm đó', token, undefined, scoped.attention)
        ).body.data;

        assert.match(deliveryPage.text, /1–1 trên 1[\s\S]*SHIP-ORDER-ATTENTION-0/);
        assert.equal(deliveryPage.attention?.kind, 'deliveries');
        assert.match(
          (await ask('xem tiếp', token, undefined, deliveryPage.attention)).body.data.text,
          /Đã xem hết/,
        );
        assert.equal(
          (await ask('xem tiếp', foreign, undefined, deliveryPage.attention)).body.data.status,
          'insufficient',
        );
        const quotesPage = (
          await ask('liệt kê các báo giá sắp hết hạn', token, undefined, deliveryPage.attention)
        ).body.data;

        assert.match(quotesPage.text, /BG-ATTENTION/);
        assert.equal(quotesPage.attention?.kind, 'quotations');
        const stockPage = (
          await ask('liệt kê hàng dưới ngưỡng tồn', token, undefined, quotesPage.attention)
        ).body.data;

        assert.match(stockPage.text, /QUOTE-SP/);
        assert.equal(stockPage.attention?.locationId, branch.id);
        assert.equal(
          (await ask('Hôm nay tại Chi nhánh Không Tồn Tại có việc gì cần xử lý?')).body.data.status,
          'insufficient',
        );
        const foreignAttention = (await ask('Hôm nay có việc gì cần xử lý?', foreign)).body.data;

        assert.doesNotMatch(foreignAttention.text, /BG-ATTENTION|SHIP-ORDER-ATTENTION|QUOTE-SP/);
        await prisma.delivery.deleteMany({
          where: { businessId, orderId: { in: orders.map(({ id }) => id) } },
        });
        await prisma.order.deleteMany({
          where: { businessId, id: { in: orders.map(({ id }) => id) } },
        });
        await prisma.inventory.delete({ where: { id: inventory.id } });
        await prisma.quotation.delete({ where: { id: attentionQuote.id } });
        await prisma.quotation.delete({ where: { id: created.body.data.id } });
        await prisma.product.delete({ where: { id: product.id } });
      },
    );

    await context.test(
      'business APIs ignore foreign tenant filters and reject ownership injection',
      async () => {
        const mine = await request<BusinessData>(`/business?businessId=${authB.user.businessId}`, {
          token: authA.accessToken,
        });

        assert.equal(mine.status, 200);
        assert.equal(mine.body.data.id, authA.user.businessId);
        assert.equal(
          (
            await request('/business', {
              method: 'PATCH',
              token: authA.accessToken,
              body: { businessId: authB.user.businessId, name: 'Injected' },
            })
          ).status,
          400,
        );
        assert.equal(
          (await request('/business', { method: 'PATCH', token: authA.accessToken, body: {} }))
            .status,
          400,
        );
        assert.equal(
          (
            await request('/business', {
              method: 'PATCH',
              token: authA.accessToken,
              body: { name: null },
            })
          ).status,
          400,
        );
        const updated = await request<BusinessData>('/business', {
          method: 'PATCH',
          token: authA.accessToken,
          body: { name: 'Updated tenant A', taxCode: 'TAX-A' },
        });

        assert.equal(updated.status, 200);
        assert.equal(updated.body.data.name, 'Updated tenant A');
        const logoDataUrl = `data:image/png;base64,${Buffer.from('test-logo').toString('base64')}`;
        const profileUpdate = await request<BusinessData>('/business', {
          method: 'PATCH',
          token: authA.accessToken,
          body: {
            name: 'Updated tenant A',
            contactPhone: '0384948998',
            email: 'store@example.test',
            address: 'Hà Nội',
            logoDataUrl,
            bankName: 'Vietcombank',
            bankAccountNumber: '123456789',
            bankAccountHolder: 'THE DUY',
          },
        });

        assert.equal(profileUpdate.status, 200, JSON.stringify(profileUpdate.body));
        assert.equal(
          (await prisma.business.findUniqueOrThrow({ where: { id: authA.user.businessId } }))
            .logoDataUrl,
          logoDataUrl,
        );
        assert.equal(
          (await request<BusinessData>('/business', { token: authA.accessToken })).body.data
            .bankAccountNumber,
          '123456789',
        );
        const audit = await request<
          {
            businessId: string;
            actorUserId: string;
            before: { name: string };
            after: { name: string };
          }[]
        >('/audit-logs?action=business.update', { token: authA.accessToken });

        assert.equal(audit.status, 200);
        assert.equal(audit.body.data.length, 2);
        assert.equal(audit.body.data[0]!.businessId, authA.user.businessId);
        assert.equal(audit.body.data[0]!.actorUserId, authA.user.id);
        assert.equal(audit.body.data[0]!.after.name, 'Updated tenant A');
        assert.notEqual(audit.body.data[1]!.before.name, 'Updated tenant A');
        assert.equal(JSON.stringify(audit.body).includes(firstPassword), false);
        const foreignAudit = await request<unknown[]>(
          `/audit-logs?resourceId=${authB.user.businessId}`,
          { token: authA.accessToken },
        );

        assert.equal(foreignAudit.status, 200);
        assert.deepEqual(foreignAudit.body.data, []);
        assert.equal(
          (await prisma.business.findUniqueOrThrow({ where: { id: authB.user.businessId } })).name,
          `Second business ${suffix}`,
        );
        const usage = await request('/business/usage', { token: authA.accessToken });
        const limits = await request('/business/limits', { token: authA.accessToken });

        assert.deepEqual(usage.body.data, {
          branches: 1,
          warehouses: 1,
          products: 0,
          employees: 1,
        });
        assert.equal(limits.body.data.active, true);
        assert.equal(limits.body.data.planCode, 'TRIAL');
        assert.equal(limits.body.data.maxBranches, 2);
        const me = await request<UserData>('/auth/me', { token: authA.accessToken });

        assert.equal(Array.isArray(me.body.data), false);
        assert.equal(me.body.data.business.name, 'Updated tenant A');
      },
    );
    await context.test(
      'Google login OTP issues only one session and persists failed attempts',
      async () => {
        const challenge = await request<{ challengeId: string }>('/auth/google-login', {
          method: 'POST',
          body: { credential: 'mock.google.token' },
        });

        assert.equal(challenge.status, 202, JSON.stringify(challenge.body));
        const { challengeId } = challenge.body.data;
        const deliveredCode = loginCodes.at(-1);

        assert.equal(deliveredCode?.email, `owner_${suffix}_owner@example.test`.toLowerCase());
        assert.ok(deliveredCode);

        const verify = (code: string) =>
          request<AuthData>('/auth/login/verify-otp', {
            method: 'POST',
            body: { challengeId, code },
          });

        const rateLimited = await request('/auth/resend-otp', {
          method: 'POST',
          body: { challengeId },
        });

        assert.equal(rateLimited.status, 429);
        const rejected = await verify(deliveredCode.code === '000000' ? '111111' : '000000');

        assert.equal(rejected.status, 401);
        const storedChallenge = await prisma.loginOtpChallenge.findUniqueOrThrow({
          where: { id: challengeId },
        });

        assert.equal(storedChallenge.attempts, 1);

        const results = await Promise.all([verify(deliveredCode.code), verify(deliveredCode.code)]);

        assert.deepEqual(results.map((result) => result.status).sort(), [200, 401]);
        assert.equal(
          results.find((result) => result.status === 200)?.body.data.user.id,
          authA.user.id,
        );
      },
    );
    await context.test(
      'catalog forms support optional classification and save combo items atomically',
      async () => {
        type CatalogRecord = {
          id: string;
          imageUrl: string | null;
          brandId: string | null;
          categoryId: string | null;
          status: string;
          description: string | null;
          purchasePrice: string;
          items?: { productId: string; quantity: string }[];
        };
        const token = authA.accessToken;
        const brand = await request<{ id: string }>('/brands', {
          method: 'POST',
          token,
          body: { name: 'Thương hiệu kiểm thử' },
        });
        const category = await request<{ id: string }>('/categories', {
          method: 'POST',
          token,
          body: { name: 'Danh mục kiểm thử' },
        });

        assert.equal(brand.status, 201, JSON.stringify(brand.body));
        assert.equal(category.status, 201, JSON.stringify(category.body));
        const brandId = brand.body.data.id;
        const categoryId = category.body.data.id;
        const imageUrl =
          'https://res.cloudinary.com/catalog/image/upload/v1/' +
          'products/'.repeat(24) +
          'sample.jpg';
        const newProduct = await request<CatalogRecord>('/products', {
          method: 'POST',
          token,
          body: {
            name: 'Ảnh kiểm thử',
            unit: 'cái',
            sellingPrice: '50000',
            purchasePrice: '42000',
            description: 'Mô tả cũ',
          },
        });

        assert.equal(newProduct.status, 201, JSON.stringify(newProduct.body));
        assert.equal(newProduct.body.data.brandId, null);
        assert.equal(newProduct.body.data.categoryId, null);
        const productPath = '/products/' + newProduct.body.data.id;
        const updateProduct = (body: unknown) =>
          request<CatalogRecord>(productPath, { method: 'PATCH', token, body });
        const edited = await updateProduct({
          imageUrl,
          description: null,
          status: 'INACTIVE',
          brandId,
          categoryId,
        });

        assert.equal(edited.status, 200, JSON.stringify(edited.body));
        assert.equal(edited.body.data.imageUrl, imageUrl);
        assert.equal(edited.body.data.description, null);
        assert.equal(edited.body.data.status, 'INACTIVE');
        assert.equal(edited.body.data.brandId, brandId);
        assert.equal(edited.body.data.categoryId, categoryId);

        const reactivated = await updateProduct({ status: 'ACTIVE', brandId: '  ' });

        assert.equal(reactivated.status, 200, JSON.stringify(reactivated.body));
        assert.equal(reactivated.body.data.imageUrl, imageUrl);
        assert.equal(reactivated.body.data.brandId, null);
        assert.equal(reactivated.body.data.categoryId, categoryId);
        const invalidCategory = await updateProduct({ categoryId: 'invalid-id' });

        assert.equal(invalidCategory.status, 400, JSON.stringify(invalidCategory.body));

        const productId = newProduct.body.data.id;
        const newCombo = await request<CatalogRecord>('/combos', {
          method: 'POST',
          token,
          body: {
            name: 'Combo kiểm thử',
            imageUrl,
            brandId: null,
            categoryId: '',
            sellingPrice: '85000',
            items: [{ productId, quantity: '1.125' }],
          },
        });

        assert.equal(newCombo.status, 201, JSON.stringify(newCombo.body));
        assert.equal(newCombo.body.data.purchasePrice, '47250');
        assert.equal(newCombo.body.data.brandId, null);
        assert.equal(newCombo.body.data.categoryId, null);
        const comboPath = '/combos/' + newCombo.body.data.id;
        const updateCombo = (body: unknown) =>
          request<CatalogRecord>(comboPath, { method: 'PATCH', token, body });
        const classified = await updateCombo({ brandId, categoryId });

        assert.equal(classified.status, 200, JSON.stringify(classified.body));
        assert.equal(classified.body.data.brandId, brandId);
        assert.equal(classified.body.data.categoryId, categoryId);
        const invalidItem = await updateCombo({
          imageUrl: null,
          items: [{ productId: randomUUID(), quantity: '1' }],
        });

        assert.ok([400, 404].includes(invalidItem.status), JSON.stringify(invalidItem.body));
        const retained = await request<CatalogRecord>(comboPath, { token });

        assert.equal(retained.body.data.imageUrl, imageUrl);
        assert.equal(retained.body.data.items?.[0]?.quantity, '1.125');
        const updatedCombo = await updateCombo({
          imageUrl: null,
          status: 'INACTIVE',
          brandId: null,
          categoryId: ' ',
          items: [{ productId, quantity: '2' }],
        });

        assert.equal(updatedCombo.status, 200, JSON.stringify(updatedCombo.body));
        assert.equal(updatedCombo.body.data.purchasePrice, '84000');
        assert.equal(updatedCombo.body.data.imageUrl, null);
        assert.equal(updatedCombo.body.data.status, 'INACTIVE');
        assert.equal(updatedCombo.body.data.brandId, null);
        assert.equal(updatedCombo.body.data.categoryId, null);
        const detail = await request<CatalogRecord>(comboPath, { token });

        assert.equal(detail.body.data.items?.[0]?.quantity, '2');
        const removedPhoto = await updateProduct({ imageUrl: null, categoryId: null });

        assert.equal(removedPhoto.status, 200, JSON.stringify(removedPhoto.body));
        assert.equal(removedPhoto.body.data.imageUrl, null);
        assert.equal(removedPhoto.body.data.categoryId, null);
      },
    );

    await context.test(
      'branch settings persist changes and only delete unused branches',
      async () => {
        const token = authB.accessToken;
        const activePath = '/branches?page=1&limit=100&status=ACTIVE';
        const inactivePath = '/branches?page=1&limit=100&status=INACTIVE';
        const active = await request<{ id: string }[]>(activePath, { token });

        assert.equal(active.status, 200, JSON.stringify(active.body));
        assert.equal(active.body.data.length, 1);
        const branchId = active.body.data[0]!.id;
        const branchPath = `/branches/${branchId}`;

        assert.equal((await request(branchPath, { token: authA.accessToken })).status, 404);
        const employees = await request<UserData[]>(`${branchPath}/users?page=1&limit=20`, {
          token,
        });

        assert.equal(employees.status, 200, JSON.stringify(employees.body));
        assert.deepEqual(employees.body.data, []);

        const updated = await request(branchPath, {
          method: 'PATCH',
          token,
          body: { name: 'Chi nhánh kiểm thử', phone: '0900000000' },
        });

        assert.equal(updated.status, 200, JSON.stringify(updated.body));
        const saved = await prisma.branch.findUniqueOrThrow({ where: { id: branchId } });

        assert.equal(saved.name, 'Chi nhánh kiểm thử');
        assert.equal(saved.phone, '0900000000');

        const lastBranch = await request(branchPath, { method: 'DELETE', token });

        assert.equal(lastBranch.status, 409, JSON.stringify(lastBranch.body));
        assert.equal(lastBranch.body.code, 'LAST_BRANCH');

        for (const status of ['INACTIVE', 'ACTIVE']) {
          const changed = await request(`${branchPath}/status`, {
            method: 'PATCH',
            token,
            body: { status },
          });

          assert.equal(changed.status, 200, JSON.stringify(changed.body));
          const rows = await request<{ id: string }[]>(
            status === 'ACTIVE' ? activePath : inactivePath,
            {
              token,
            },
          );

          assert.equal(rows.status, 200, JSON.stringify(rows.body));
          assert.ok(rows.body.data.some((row) => row.id === branchId));
        }

        const subscription = await prisma.subscription.findFirstOrThrow({
          where: { businessId: authB.user.businessId, status: 'TRIAL' },
        });
        const snapshot = subscription.planSnapshot;

        assert.ok(snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot));
        await prisma.subscription.update({
          where: { id: subscription.id },
          data: { planSnapshot: { ...snapshot, maxBranches: 2 } },
        });

        const created = await request<{ id: string }>('/branches', {
          method: 'POST',
          token,
          body: { name: 'Chi nhánh mới', phone: '0900000001' },
        });

        assert.equal(created.status, 201, JSON.stringify(created.body));
        const createdRow = await prisma.branch.findUniqueOrThrow({
          where: { id: created.body.data.id },
        });

        assert.equal(createdRow.businessId, authB.user.businessId);
        assert.equal(createdRow.name, 'Chi nhánh mới');

        const product = await prisma.product.create({
          data: {
            businessId: createdRow.businessId,
            code: 'BRANCH-STOCK',
            name: 'Branch stock',
            unit: 'item',
          },
        });

        await prisma.inventory.create({
          data: {
            businessId: createdRow.businessId,
            warehouseId: branchId,
            productId: product.id,
            quantity: '1',
          },
        });

        const linkedBranch = await request(branchPath, { method: 'DELETE', token });

        assert.equal(linkedBranch.status, 409, JSON.stringify(linkedBranch.body));
        assert.equal(linkedBranch.body.code, 'BRANCH_IN_USE');

        const newBranchPath = `/branches/${createdRow.id}`;
        const foreignDelete = await request(newBranchPath, {
          method: 'DELETE',
          token: authA.accessToken,
        });

        assert.equal(foreignDelete.status, 404);

        const removed = await request<{ deleted: boolean }>(newBranchPath, {
          method: 'DELETE',
          token,
        });

        assert.equal(removed.status, 200, JSON.stringify(removed.body));
        assert.equal(removed.body.data.deleted, true);
        assert.equal(await prisma.branch.count({ where: { id: createdRow.id } }), 0);
        assert.equal(await prisma.branch.count({ where: { id: branchId } }), 1);
        assert.equal(
          await prisma.auditLog.count({
            where: { resourceId: createdRow.id, action: 'branches.deleteBranch' },
          }),
          1,
        );
      },
    );

    await context.test('warehouse settings manage records and assigned employees', async () => {
      const { businessId, id: userId } = authB.user;
      const token = authB.accessToken;
      const subscription = await prisma.subscription.findFirstOrThrow({
        where: { businessId, status: 'TRIAL' },
      });
      const snapshot = subscription.planSnapshot;

      assert.ok(snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot));
      await prisma.subscription.update({
        where: { id: subscription.id },
        data: { planSnapshot: { ...snapshot, maxWarehouses: 2 } },
      });

      const settings = await prisma.businessSetting.findUniqueOrThrow({ where: { businessId } });
      const list = await request<{ id: string }[]>('/warehouses?page=1&limit=100&status=ACTIVE', {
        token,
      });

      assert.equal(list.status, 200);
      assert.ok(list.body.data.some(({ id }) => id === settings.defaultWarehouseId));

      const created = await request<{ id: string }>('/warehouses', {
        method: 'POST',
        token,
        body: { name: 'Kho mới', address: 'Hà Nội' },
      });

      assert.equal(created.status, 201, JSON.stringify(created.body));
      const id = created.body.data.id;
      const path = `/warehouses/${id}`;
      const usersPath = `${path}/users?page=1&limit=20`;
      const edited = await request(path, {
        method: 'PATCH',
        token,
        body: { name: 'Kho đã sửa', address: 'Hải Phòng' },
      });

      assert.equal(edited.status, 200, JSON.stringify(edited.body));
      const warehouse = await prisma.warehouse.findUniqueOrThrow({ where: { id } });

      assert.equal(warehouse.name, 'Kho đã sửa');
      assert.equal(warehouse.address, 'Hải Phòng');
      assert.equal((await request(usersPath, { token: authA.accessToken })).status, 404);
      assert.equal(
        (await request(path, { method: 'DELETE', token: authA.accessToken })).status,
        404,
      );

      await prisma.user.update({ where: { id: userId }, data: { warehouseId: id } });

      const employees = await request<Pick<UserData, 'id' | 'fullName' | 'username'>[]>(usersPath, {
        token,
      });

      assert.equal(employees.status, 200, JSON.stringify(employees.body));
      assert.deepEqual(employees.body.data, [
        { id: userId, fullName: authB.user.fullName, username: authB.user.username },
      ]);
      const linked = await request(path, { method: 'DELETE', token });

      assert.equal(linked.status, 409, JSON.stringify(linked.body));
      assert.equal(linked.body.code, 'WAREHOUSE_IN_USE');

      const defaultWarehouse = await request(`/warehouses/${settings.defaultWarehouseId}`, {
        method: 'DELETE',
        token,
      });

      assert.equal(defaultWarehouse.status, 409);

      await prisma.user.update({ where: { id: userId }, data: { warehouseId: null } });
      const deleted = await request<{ deleted: boolean }>(path, { method: 'DELETE', token });

      assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
      assert.equal(deleted.body.data.deleted, true);
      assert.equal(await prisma.warehouse.count({ where: { id } }), 0);
    });

    await context.test(
      'role summaries reflect grants and user counts without crossing tenants',
      async () => {
        const token = authA.accessToken;
        const created = await request<{ id: string }>('/roles', {
          method: 'POST',
          token,
          body: { name: 'Role editor test' },
        });

        assert.equal(created.status, 201, JSON.stringify(created.body));
        const roleId = created.body.data.id;
        const grants = await request(`/roles/${roleId}/permissions`, {
          method: 'PUT',
          token,
          body: { permissionCodes: ['inventory.read', 'products.read'] },
        });

        assert.equal(grants.status, 200, JSON.stringify(grants.body));

        type RoleSummary = { id: string; permissionCodes: string[]; userCount: number | null };
        const list = await request<RoleSummary[]>('/roles?includeSummary=true', { token });

        assert.equal(list.status, 200, JSON.stringify(list.body));
        const item = list.body.data.find(({ id }) => id === roleId);

        assert.ok(item);
        assert.deepEqual([...item.permissionCodes].sort(), ['inventory.read', 'products.read']);
        assert.equal(item.userCount, 0);
        assert.equal(list.body.data.find(({ id }) => id === authA.user.role.id)?.userCount, 1);

        const foreign = await request<RoleSummary[]>('/roles?includeSummary=true', {
          token: authB.accessToken,
        });

        assert.equal(foreign.status, 200, JSON.stringify(foreign.body));
        assert.ok(!foreign.body.data.some(({ id }) => id === roleId));

        const deleted = await request(`/roles/${roleId}`, { method: 'DELETE', token });

        assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
      },
    );

    await context.test(
      'staff edit saves role, workplace and hire date together and revokes the old session',
      async () => {
        const { businessId } = authA.user;
        const token = authA.accessToken;
        const branch = await prisma.branch.findFirstOrThrow({ where: { businessId } });
        const warehouse = await prisma.warehouse.create({
          data: { businessId, name: 'Kho phân công nhân viên', code: 'STAFF_EDIT_TEST' },
        });
        const sales = await prisma.role.findFirstOrThrow({ where: { businessId, code: 'SALES' } });
        const warehouseStaff = await request<{ id: string }>('/roles', {
          method: 'POST',
          token,
          body: { name: 'Vai trò kho tùy chỉnh' },
        });

        assert.equal(warehouseStaff.status, 201, JSON.stringify(warehouseStaff.body));

        const roleId = warehouseStaff.body.data.id;

        assert.equal(
          (
            await request(`/roles/${roleId}/permissions`, {
              method: 'PUT',
              token,
              body: { permissionCodes: ['inventory.read', 'branches.write'] },
            })
          ).status,
          200,
        );

        const username = `assignment_${suffix.toLowerCase()}`;
        const created = await request<{ id: string }>('/users', {
          method: 'POST',
          token,
          body: {
            username,
            password: firstPassword,
            phoneNumber: `staff-${suffix.slice(0, 12)}`,
            email: `${username}@example.test`,
            roleId: sales.id,
            branchId: branch.id,
            warehouseId: null,
            hireDate: '2026-11-19',
            firstName: 'An',
            lastName: 'Trần',
            profile: {
              firstName: 'An',
              lastName: 'Trần',
              dob: '1998-06-15',
              address: 'Hà Nội',
              gender: 'OTHER',
            },
          },
        });

        assert.equal(created.status, 201, JSON.stringify(created.body));

        const original = await login(username, firstPassword);

        assert.equal(original.status, 200, JSON.stringify(original.body));
        const path = `/users/${created.body.data.id}`;
        const patch = {
          roleId,
          branchId: null,
          warehouseId: warehouse.id,
          hireDate: '2026-11-20',
          profile: { dob: null, address: null },
        };

        assert.equal(
          (await request(path, { method: 'PATCH', token: authB.accessToken, body: patch })).status,
          404,
        );
        const updated = await request<typeof patch>(path, { method: 'PATCH', token, body: patch });

        assert.equal(updated.status, 200, JSON.stringify(updated.body));
        assert.equal(updated.body.data.roleId, roleId);
        assert.equal(updated.body.data.branchId, null);
        assert.equal(updated.body.data.warehouseId, warehouse.id);
        assert.equal(updated.body.data.hireDate.slice(0, 10), patch.hireDate);
        assert.equal(updated.body.data.profile.dob, null);
        assert.equal(
          (await request('/auth/me', { token: original.body.data.accessToken })).status,
          401,
        );

        const next = await login(username, firstPassword);

        assert.equal(next.status, 200, JSON.stringify(next.body));
        assert.equal(next.body.data.user.workLocation?.id, warehouse.id);
        assert.deepEqual(next.body.data.user.permissions, ['inventory.read']);
      },
    );

    await context.test(
      'location managers may only operate on the assigned location',
      async (scope) => {
        const { businessId } = authA.user;
        const token = authA.accessToken;
        const branch = await prisma.branch.findFirstOrThrow({ where: { businessId } });
        const otherBranch = await prisma.branch.create({
          data: { businessId, name: 'Chi nhánh ngoài phạm vi', code: 'OTHER_MANAGED_TEST' },
        });
        const warehouse = await prisma.warehouse.create({
          data: { businessId, name: 'Kho được quản lý', code: 'MANAGED_TEST' },
        });
        const otherWarehouse = await prisma.warehouse.create({
          data: { businessId, name: 'Kho ngoài phạm vi', code: 'OTHER_MANAGED_TEST' },
        });
        const branchStock = await prisma.warehouse.findFirstOrThrow({
          where: { businessId, branchId: branch.id },
        });
        const product = await prisma.product.create({
          data: {
            businessId,
            code: 'LOCATION_SCOPE_TEST',
            name: 'Hàng kiểm tra phạm vi',
            unit: 'cái',
          },
        });

        await prisma.inventory.createMany({
          data: [
            { businessId, productId: product.id, warehouseId: branchStock.id, quantity: 7 },
            { businessId, productId: product.id, warehouseId: warehouse.id, quantity: 11 },
            { businessId, productId: product.id, warehouseId: otherWarehouse.id, quantity: 99 },
          ],
        });
        const role = await prisma.role.findFirstOrThrow({ where: { businessId, code: 'SALES' } });
        const warehouseRole = await prisma.role.findFirstOrThrow({
          where: { businessId, code: 'WAREHOUSE' },
        });
        const localCustomerCode = 'SCOPE_TEST_CUSTOMER_LOCAL';
        const passwordHash = await module.get(PasswordService).hash(firstPassword);
        const employees = await Promise.all(
          ['primary', 'replacement', 'warehouse', 'warehouse_replacement'].map((name) =>
            prisma.user.create({
              data: {
                businessId,
                branchId: name.startsWith('warehouse') ? null : branch.id,
                warehouseId: name.startsWith('warehouse') ? warehouse.id : otherWarehouse.id,
                roleId: name.startsWith('warehouse') ? warehouseRole.id : role.id,
                username: `manager_${name}_${suffix.toLowerCase()}`,
                fullName: `Nhân viên ${name}`,
                passwordHash,
              },
            }),
          ),
        );
        const [primary, replacement, warehouseEmployee, warehouseReplacement] = employees;
        const userIds = employees.map(({ id }) => id);

        scope.after(async () => {
          await prisma.customer.deleteMany({ where: { businessId, code: localCustomerCode } });
          await prisma.authSession.deleteMany({ where: { userId: { in: userIds } } });
          await prisma.auditLog.deleteMany({ where: { actorUserId: { in: userIds } } });
          await prisma.user.deleteMany({ where: { id: { in: userIds } } });
          await prisma.inventory.deleteMany({ where: { businessId, productId: product.id } });
          await prisma.product.delete({ where: { id: product.id } });
          await prisma.warehouse.deleteMany({
            where: { id: { in: [warehouse.id, otherWarehouse.id, otherBranch.id] } },
          });
          await prisma.branch.delete({ where: { id: otherBranch.id } });
        });

        const branchPath = `/users/location-managers/branches/${branch.id}`;
        const warehousePath = `/users/location-managers/warehouses/${warehouse.id}`;

        type ManagerEmployee = {
          id: string;
          role: { id: string; code: string };
          previousRole: { code: string } | null;
        };
        const manager = (path: string, userId: string, bearer = token) =>
          request<{ current: ManagerEmployee; previous: ManagerEmployee | null }>(path, {
            token: bearer,
            method: 'PATCH',
            body: { userId },
          });

        type ManagerCandidates = { candidates: { id: string }[]; eligibleCount: number };
        const branchCandidates = await request<ManagerCandidates>(`${branchPath}?keyword=PRIMARY`, {
          token,
        });

        assert.equal(branchCandidates.status, 200, JSON.stringify(branchCandidates.body));
        assert.equal(branchCandidates.body.data.eligibleCount, 2);
        assert.deepEqual(
          branchCandidates.body.data.candidates.map(({ id }) => id),
          [primary!.id],
        );
        const unmatched = await request<ManagerCandidates>(
          `${branchPath}?keyword=missing-employee`,
          { token },
        );

        assert.equal(unmatched.body.data.eligibleCount, 2);
        assert.deepEqual(unmatched.body.data.candidates, []);
        const otherWarehousePath = `/users/location-managers/warehouses/${otherWarehouse.id}`;
        const otherCandidates = await request<ManagerCandidates>(otherWarehousePath, { token });

        assert.equal(otherCandidates.body.data.eligibleCount, 0);
        assert.equal((await manager(otherWarehousePath, primary!.id)).status, 409);
        const initial = await login(primary!.username, firstPassword);

        assert.equal(initial.status, 200, JSON.stringify(initial.body));
        assert.equal(initial.body.data.user.workLocation?.id, branch.id);
        const salesToken = initial.body.data.accessToken;
        const pos = await request<{ branches: { id: string }[]; warehouses: { id: string }[] }>(
          '/pos/context',
          { token: salesToken },
        );

        assert.equal(pos.status, 200, JSON.stringify(pos.body));
        assert.deepEqual(
          pos.body.data.branches.map(({ id }) => id),
          [branch.id],
        );
        assert.deepEqual(
          pos.body.data.warehouses.map(({ id }) => id),
          [branchStock.id],
        );
        assert.equal(
          (await request(`/warehouses/${otherWarehouse.id}`, { token: salesToken })).status,
          404,
        );
        assert.equal(
          (
            await request(
              `/pos/products/search?warehouseId=${otherWarehouse.id}&branchId=${branch.id}`,
              { token: salesToken },
            )
          ).status,
          404,
        );
        const localCustomer = await request<{ id: string }>('/customers', {
          method: 'POST',
          token: salesToken,
          body: { name: 'Khách tại quầy', code: localCustomerCode },
        });

        assert.equal(localCustomer.status, 201, JSON.stringify(localCustomer.body));
        assert.equal(
          (await request(`/customers/${localCustomer.body.data.id}`, { token: salesToken })).status,
          200,
        );
        const warehouseStaff = await login(warehouseEmployee!.username, firstPassword);

        assert.equal(warehouseStaff.status, 200, JSON.stringify(warehouseStaff.body));
        assert.equal(warehouseStaff.body.data.user.workLocation?.id, warehouse.id);
        const warehouseStaffToken = warehouseStaff.body.data.accessToken;
        const warehouseStaffStock = await request<{ warehouseId: string; quantity: string }[]>(
          `/inventory?productId=${product.id}`,
          { token: warehouseStaffToken },
        );

        assert.equal(warehouseStaffStock.status, 200, JSON.stringify(warehouseStaffStock.body));
        assert.deepEqual(
          warehouseStaffStock.body.data.map(({ warehouseId, quantity }) => [warehouseId, quantity]),
          [[warehouse.id, '11']],
        );
        assert.equal((await request('/pos/context', { token: warehouseStaffToken })).status, 403);
        assert.equal(
          (
            await request(`/stock-transfers/source-stock?warehouseId=${otherWarehouse.id}`, {
              token: warehouseStaffToken,
            })
          ).status,
          404,
        );
        assert.equal(
          (
            await request(`/stock-transfers/source-stock?warehouseId=${warehouse.id}`, {
              token: warehouseStaffToken,
            })
          ).status,
          200,
        );
        assert.equal((await manager(branchPath, authB.user.id)).status, 409);
        const firstManager = await manager(branchPath, primary!.id);

        assert.equal(firstManager.status, 200, JSON.stringify(firstManager.body));
        assert.equal(firstManager.body.data.current.role.code, 'BRANCH_MANAGER');
        assert.equal(firstManager.body.data.current.previousRole?.code, 'SALES');
        assert.equal(firstManager.body.data.previous, null);
        const directGrant = await request(`/users/${replacement!.id}/role`, {
          method: 'PATCH',
          token,
          body: { roleId: firstManager.body.data.current.role.id },
        });

        assert.equal(directGrant.status, 403);
        const directRemoval = await request(`/users/${primary!.id}/role`, {
          method: 'PATCH',
          token,
          body: { roleId: role.id },
        });

        assert.equal(directRemoval.status, 409);
        assert.equal((await refresh(initial.body.data.refreshToken)).status, 401);
        assert.equal(
          (await request('/auth/me', { token: initial.body.data.accessToken })).status,
          401,
        );
        const branchLogin = await login(primary!.username, firstPassword);

        assert.equal(branchLogin.status, 200, JSON.stringify(branchLogin.body));
        assert.equal(branchLogin.body.data.user.role.code, 'BRANCH_MANAGER');
        assert.equal(branchLogin.body.data.user.managedLocation?.id, branch.id);
        const branchToken = branchLogin.body.data.accessToken;
        const branches = await request<{ id: string }[]>('/branches', { token: branchToken });

        assert.equal(branches.status, 200);
        assert.deepEqual(
          branches.body.data.map(({ id }) => id),
          [branch.id],
        );
        assert.equal(
          (await request(`/branches/${otherBranch.id}`, { token: branchToken })).status,
          404,
        );
        assert.equal(
          (await request(`/warehouses/${warehouse.id}`, { token: branchToken })).status,
          404,
        );
        assert.equal((await request('/dashboard/overview', { token: branchToken })).status, 403);
        const branchInventory = await request<{ warehouseId: string; quantity: string }[]>(
          `/inventory?productId=${product.id}`,
          { token: branchToken },
        );

        assert.equal(branchInventory.status, 200, JSON.stringify(branchInventory.body));
        assert.deepEqual(
          branchInventory.body.data.map(({ warehouseId, quantity }) => [warehouseId, quantity]),
          [[branchStock.id, '7']],
        );
        assert.equal((await manager(branchPath, replacement!.id, branchToken)).status, 403);
        assert.equal(
          (
            await request(`/branches/${branch.id}`, {
              token: branchToken,
              method: 'PATCH',
              body: { name: 'Blocked' },
            })
          ).status,
          403,
        );

        assert.equal((await manager(warehousePath, warehouseEmployee!.id)).status, 200);
        assert.equal((await refresh(warehouseStaff.body.data.refreshToken)).status, 401);
        const warehouseLogin = await login(warehouseEmployee!.username, firstPassword);

        assert.equal(warehouseLogin.status, 200, JSON.stringify(warehouseLogin.body));
        assert.equal(warehouseLogin.body.data.user.role.code, 'WAREHOUSE_MANAGER');
        assert.equal(warehouseLogin.body.data.user.managedLocation?.kind, 'warehouses');
        assert.equal(warehouseLogin.body.data.user.managedLocation?.id, warehouse.id);
        const warehouseToken = warehouseLogin.body.data.accessToken;
        const warehouses = await request<{ id: string }[]>('/warehouses', {
          token: warehouseToken,
        });

        assert.equal(warehouses.status, 200);
        assert.deepEqual(
          warehouses.body.data.map(({ id }) => id),
          [warehouse.id],
        );
        assert.equal(
          (await request(`/warehouses/${otherWarehouse.id}`, { token: warehouseToken })).status,
          404,
        );
        assert.equal(
          (await request(`/branches/${branch.id}`, { token: warehouseToken })).status,
          404,
        );
        assert.equal(
          (
            await request(`/warehouses/${warehouse.id}`, {
              token: warehouseToken,
              method: 'DELETE',
            })
          ).status,
          403,
        );
        assert.equal((await request('/pos/context', { token: warehouseToken })).status, 403);
        assert.equal((await request('/purchases', { token: warehouseToken })).status, 200);
        const warehouseAssistant = await request('/management-assistant/questions', {
          method: 'POST',
          token: warehouseToken,
          body: { question: 'Có bao nhiêu chi nhánh?' },
        });

        assert.equal(warehouseAssistant.status, 403);
        const warehouseInventory = await request<{ warehouseId: string; quantity: string }[]>(
          `/inventory?productId=${product.id}`,
          { token: warehouseToken },
        );

        assert.equal(warehouseInventory.status, 200, JSON.stringify(warehouseInventory.body));
        assert.deepEqual(
          warehouseInventory.body.data.map(({ warehouseId, quantity }) => [warehouseId, quantity]),
          [[warehouse.id, '11']],
        );

        const branchHandOver = await manager(branchPath, replacement!.id);

        assert.equal(branchHandOver.status, 200, JSON.stringify(branchHandOver.body));
        assert.equal(branchHandOver.body.data.previous?.role.id, role.id);
        assert.equal(branchHandOver.body.data.previous?.previousRole, null);
        assert.equal(branchHandOver.body.data.current.role.code, 'BRANCH_MANAGER');
        assert.equal(branchHandOver.body.data.current.previousRole?.code, 'SALES');
        assert.equal((await request('/auth/me', { token: branchToken })).status, 401);
        const former = await login(primary!.username, firstPassword);

        assert.equal(former.status, 200, JSON.stringify(former.body));
        assert.equal(former.body.data.user.role.id, role.id);
        assert.equal(former.body.data.user.managedLocation, undefined);
        assert.equal(former.body.data.user.workLocation?.id, branch.id);

        const warehouseHandOver = await manager(warehousePath, warehouseReplacement!.id);

        assert.equal(warehouseHandOver.status, 200, JSON.stringify(warehouseHandOver.body));
        assert.equal(warehouseHandOver.body.data.previous?.role.id, warehouseRole.id);
        assert.equal(warehouseHandOver.body.data.previous?.previousRole, null);
        assert.equal(warehouseHandOver.body.data.current.role.code, 'WAREHOUSE_MANAGER');
        assert.equal(warehouseHandOver.body.data.current.previousRole?.code, 'WAREHOUSE');
        assert.equal((await request('/auth/me', { token: warehouseToken })).status, 401);
        const formerWarehouse = await login(warehouseEmployee!.username, firstPassword);

        assert.equal(formerWarehouse.status, 200, JSON.stringify(formerWarehouse.body));
        assert.equal(formerWarehouse.body.data.user.role.id, warehouseRole.id);
        assert.equal(formerWarehouse.body.data.user.managedLocation, undefined);
        assert.equal(formerWarehouse.body.data.user.workLocation?.id, warehouse.id);
      },
    );

    await context.test(
      'workforce plans, approvals and monthly totals stay within each location',
      async (scope) => {
        const { businessId } = authA.user;
        const owner = authA.accessToken;
        const branch = await prisma.branch.create({
          data: { businessId, name: 'Workforce branch', code: 'WORKFORCE_BRANCH' },
        });
        const warehouse = await prisma.warehouse.create({
          data: { businessId, name: 'Workforce warehouse', code: 'WORKFORCE_WH' },
        });
        const sales = await prisma.role.findFirstOrThrow({ where: { businessId, code: 'SALES' } });
        const storage = await prisma.role.findFirstOrThrow({
          where: { businessId, code: 'WAREHOUSE' },
        });
        const passwordHash = await module.get(PasswordService).hash(firstPassword);
        const users = [];

        for (const [index, name] of [
          'branch-manager',
          'ann',
          'binh',
          'warehouse-manager',
          'chi',
        ].entries()) {
          users.push(
            await prisma.user.create({
              data: {
                businessId,
                branchId: index < 3 ? branch.id : null,
                warehouseId: index < 3 ? null : warehouse.id,
                roleId: index < 3 ? sales.id : storage.id,
                username: 'work_' + name + '_' + suffix.toLowerCase(),
                fullName: name,
                passwordHash,
              },
            }),
          );
        }

        const [branchManager, ann, binh, warehouseManager, chi] = users as [
          (typeof users)[number],
          (typeof users)[number],
          (typeof users)[number],
          (typeof users)[number],
          (typeof users)[number],
        ];
        const userIds = users.map(({ id }) => id);

        scope.after(async () => {
          await prisma.staffWorkRequest.deleteMany({
            where: { businessId, userId: { in: userIds } },
          });
          await prisma.staffAttendance.deleteMany({
            where: { businessId, userId: { in: userIds } },
          });
          await prisma.employeeSchedule.deleteMany({
            where: { businessId, userId: { in: userIds } },
          });
          await prisma.staffWeeklyPlan.deleteMany({
            where: { businessId, OR: [{ branchId: branch.id }, { warehouseId: warehouse.id }] },
          });
          await prisma.authSession.deleteMany({ where: { userId: { in: userIds } } });
          await prisma.auditLog.deleteMany({ where: { actorUserId: { in: userIds } } });
          await prisma.user.deleteMany({ where: { id: { in: userIds } } });
          await prisma.warehouse.deleteMany({
            where: { businessId, id: { in: [warehouse.id, branch.id] } },
          });
          await prisma.branch.delete({ where: { id: branch.id } });
        });

        const branchScope = { kind: 'branches', locationId: branch.id };
        const warehouseScope = { kind: 'warehouses', locationId: warehouse.id };

        for (const [place, user] of [
          [branchScope, branchManager],
          [warehouseScope, warehouseManager],
        ] as const) {
          const assigned = await request(
            '/users/location-managers/' + place.kind + '/' + place.locationId,
            {
              token: owner,
              method: 'PATCH',
              body: { userId: user.id },
            },
          );

          assert.equal(assigned.status, 200, JSON.stringify(assigned.body));
        }

        const tokens = await Promise.all(
          users.map(async ({ username }) => {
            const logged = await login(username, firstPassword);

            assert.equal(logged.status, 200, JSON.stringify(logged.body));

            return logged.body.data.accessToken;
          }),
        );
        const [branchToken, annToken, binhToken, warehouseToken, chiToken] = tokens as [
          string,
          string,
          string,
          string,
          string,
        ];
        const millis = 86_400_000;
        const today = new Date(Date.now() + 25_200_000).toISOString().slice(0, 10);
        const date = (offset: number) =>
          new Date(Date.parse(today) + offset * millis).toISOString().slice(0, 10);
        const monday = 7 - ((new Date(today).getUTCDay() + 6) % 7);
        const week = date(monday);
        const tuesday = date(monday + 1);
        const root = '/staff-workforce';
        const branchWeek = root + '/week?' + new URLSearchParams({ ...branchScope, week });
        const warehouseWeek = root + '/week?' + new URLSearchParams({ ...warehouseScope, week });
        const ownWeek = root + '/me?week=' + week;
        const body = (token: string, data: unknown, method = 'POST') => ({
          token,
          body: data,
          method,
        });
        const hours = { startTime: '08:00', endTime: '12:00' };
        const templates = root + '/shift-templates';
        const branchTemplates = templates + '?' + new URLSearchParams(branchScope);
        const warehouseTemplates = templates + '?' + new URLSearchParams(warehouseScope);
        const morningTemplate = { ...branchScope, name: 'Ca sáng', ...hours };
        const sample = await request<{ id: string; startTime: string; endTime: string }>(
          templates,
          body(branchToken, morningTemplate),
        );

        assert.equal(sample.status, 201, JSON.stringify(sample.body));
        assert.equal(sample.body.data.endTime, '12:00');
        assert.equal(
          (await request(templates, body(branchToken, { ...morningTemplate, name: 'ca sáng' })))
            .status,
          409,
        );
        const templatePath = templates + '/' + sample.body.data.id;

        for (const [endTime, message] of [
          ['00:00', /phải sau giờ bắt đầu/],
          ['08:00', /phải sau giờ bắt đầu/],
          ['11:59', /ít nhất 4 tiếng/],
        ] as const) {
          const data = { ...morningTemplate, endTime };
          const create = await request(templates, body(branchToken, data));
          const edit = await request(templatePath, body(branchToken, data, 'PATCH'));

          for (const rejected of [create, edit]) {
            assert.equal(rejected.status, 400);
            assert.match(JSON.stringify(rejected.body), message);
          }
        }

        assert.equal((await request(branchTemplates, { token: annToken })).status, 403);
        assert.equal((await request(branchTemplates, { token: warehouseToken })).status, 403);
        assert.deepEqual(
          (await request<unknown[]>(warehouseTemplates, { token: warehouseToken })).body.data,
          [],
        );
        assert.deepEqual((await request<unknown[]>(branchTemplates, { token: owner })).body.data, [
          sample.body.data,
        ]);

        await prisma.shiftTemplate.update({
          where: { id: sample.body.data.id },
          data: { endTime: '00:00' },
        });
        const shift = await request<{ endTime: string }[]>(branchTemplates, { token: branchToken });

        assert.equal(shift.body.data[0]?.endTime, '00:00');
        const afternoonTemplate = {
          ...branchScope,
          name: 'Ca chiều',
          startTime: '13:00',
          endTime: '17:00',
        };
        const updated = await request<{ startTime: string; endTime: string }>(
          templatePath,
          body(branchToken, afternoonTemplate, 'PATCH'),
        );

        assert.equal(updated.status, 200, JSON.stringify(updated.body));
        assert.equal(updated.body.data.endTime, '17:00');
        assert.equal(
          (
            await request(templatePath + '?' + new URLSearchParams(warehouseScope), {
              token: warehouseToken,
              method: 'DELETE',
            })
          ).status,
          404,
        );
        assert.equal(
          (
            await request(templatePath + '?' + new URLSearchParams(branchScope), {
              token: branchToken,
              method: 'DELETE',
            })
          ).status,
          200,
        );
        assert.deepEqual(
          (await request<unknown[]>(branchTemplates, { token: branchToken })).body.data,
          [],
        );

        const availabilityPayload = {
          week,
          windows: [
            { workDate: week, ...hours },
            { workDate: tuesday, ...hours },
          ],
        };
        const saveAvailability = (windows = availabilityPayload.windows) =>
          request<{ registered: number }>(
            root + '/availability',
            body(annToken, { week, windows }),
          );
        const invalidWindows = [
          { startTime: '08:00', endTime: '11:59', message: /ít nhất 4 tiếng/ },
          { startTime: '20:00', endTime: '08:00', message: /phải sau giờ bắt đầu/ },
          { startTime: '08:00', endTime: '08:00', message: /phải sau giờ bắt đầu/ },
        ];

        for (const { startTime, endTime, message } of invalidWindows) {
          const window = { workDate: week, startTime, endTime };
          const weekly = await saveAvailability([window, { workDate: tuesday, ...hours }]);
          const single = await request(
            root + '/requests',
            body(annToken, { kind: 'AVAILABILITY', ...window }),
          );

          for (const rejected of [weekly, single]) {
            assert.equal(rejected.status, 400);
            assert.match(JSON.stringify(rejected.body), message);
          }
        }

        const availability = await saveAvailability();

        assert.equal(availability.status, 201, JSON.stringify(availability.body));
        assert.equal(availability.body.data.registered, 2);
        assert.equal((await saveAvailability()).body.data.registered, 0);
        const conflicting = await saveAvailability([
          { workDate: date(monday + 2), ...hours },
          { workDate: week, startTime: '09:00', endTime: '13:00' },
        ]);

        assert.equal(conflicting.status, 409);
        assert.equal(
          await prisma.staffWorkRequest.count({
            where: { businessId, userId: ann.id, kind: 'AVAILABILITY' },
          }),
          2,
        );
        assert.equal((await request(branchWeek, { token: warehouseToken })).status, 403);
        assert.equal((await request(branchWeek, { token: annToken })).status, 403);
        assert.equal((await request(warehouseWeek, { token: branchToken })).status, 403);

        const draft = {
          ...branchScope,
          week,
          version: 0,
          assignments: [
            { workDate: week, userId: ann.id, ...hours },
            { workDate: tuesday, userId: binh.id, ...hours },
          ],
          coverage: [
            { workDate: week, minimum: 2, ...hours },
            { workDate: tuesday, minimum: 1, ...hours },
          ],
          targets: [
            { userId: ann.id, minutes: 240 },
            { userId: binh.id, minutes: 240 },
          ],
        };

        type Plan = { version: number };
        type Shift = { id: string; userId: string };
        type OwnWeek = { shifts: Shift[]; swapOptions: Shift[] };
        type WorkWeek = { shifts: Shift[]; coverageGaps: unknown[] };
        type Monthly = {
          employees: {
            id: string;
            days: {
              day: string;
              hours: {
                workedMinutes: number;
                pendingMinutes: number;
                excusedMinutes: number;
                unexcusedMinutes: number;
              };
            }[];
          }[];
        };
        const saved = await request<Plan>(root + '/plan', body(branchToken, draft, 'PUT'));

        assert.equal(saved.status, 200, JSON.stringify(saved.body));
        assert.equal((await request(root + '/plan', body(owner, draft, 'PUT'))).status, 403);
        assert.deepEqual(
          (await request<OwnWeek>(ownWeek, { token: annToken })).body.data.shifts,
          [],
        );
        const publish = (
          token: string,
          location: { kind: string; locationId: string },
          version: number,
        ) => request(root + '/plan/publish', body(token, { ...location, week, version }));

        assert.equal(
          (await publish(branchToken, branchScope, saved.body.data.version)).status,
          400,
        );
        const fixed = await request<Plan>(
          root + '/plan',
          body(
            branchToken,
            {
              ...draft,
              version: saved.body.data.version,
              coverage: draft.coverage.map((rule) => ({ ...rule, minimum: 1 })),
              targets: [
                { userId: ann.id, minutes: 241 },
                { userId: binh.id, minutes: 240 },
              ],
            },
            'PUT',
          ),
        );

        assert.equal(
          (await publish(branchToken, branchScope, fixed.body.data.version)).status,
          400,
        );
        const ready = await request<Plan>(
          root + '/plan',
          body(
            branchToken,
            {
              ...draft,
              version: fixed.body.data.version,
              coverage: draft.coverage.map((rule) => ({ ...rule, minimum: 1 })),
            },
            'PUT',
          ),
        );
        const published = await publish(branchToken, branchScope, ready.body.data.version);

        assert.equal(published.status, 201, JSON.stringify(published.body));
        const own = await request<OwnWeek>(ownWeek, { token: annToken });

        assert.equal(own.body.data.shifts.length, 1);
        assert.equal(own.body.data.swapOptions.length, 1);
        assert.equal((await request(branchWeek, { token: owner })).status, 200);
        assert.equal((await request(warehouseWeek, { token: owner })).status, 200);

        const warehouseDraft = await request<Plan>(
          root + '/plan',
          body(
            warehouseToken,
            {
              ...warehouseScope,
              week,
              version: 0,
              assignments: [{ workDate: week, userId: chi.id, ...hours }],
              coverage: [{ workDate: week, minimum: 1, ...hours }],
              targets: [{ userId: chi.id, minutes: 240 }],
            },
            'PUT',
          ),
        );

        assert.equal(warehouseDraft.status, 200, JSON.stringify(warehouseDraft.body));
        assert.equal(
          (await publish(warehouseToken, warehouseScope, warehouseDraft.body.data.version)).status,
          201,
        );
        const warehouseSchedule = await request<Shift[]>(
          '/employee-schedules/me?from=' + week + '&to=' + week,
          { token: chiToken },
        );

        assert.equal(warehouseSchedule.status, 200, JSON.stringify(warehouseSchedule.body));
        assert.equal(warehouseSchedule.body.data.length, 1);

        const create = (token: string, data: unknown) =>
          request<{ id: string }>(root + '/requests', body(token, data));
        const review = (token: string, id: string, place = branchScope, status = 'APPROVED') =>
          request(root + '/requests/' + id + '/review', body(token, { ...place, status }, 'PATCH'));
        const swap = await create(annToken, {
          kind: 'SWAP',
          workDate: week,
          scheduleId: own.body.data.shifts[0]!.id,
          otherScheduleId: own.body.data.swapOptions[0]!.id,
        });

        assert.equal(swap.status, 201, JSON.stringify(swap.body));
        assert.equal((await review(warehouseToken, swap.body.data.id, warehouseScope)).status, 404);
        assert.equal((await review(branchToken, swap.body.data.id)).status, 200);
        assert.equal(
          (await request<OwnWeek>(ownWeek, { token: binhToken })).body.data.shifts[0]?.id,
          own.body.data.shifts[0]?.id,
        );
        const leave = await create(annToken, {
          kind: 'LEAVE',
          workDate: tuesday,
          startTime: '10:00',
          endTime: '12:00',
        });

        assert.equal(leave.status, 201, JSON.stringify(leave.body));
        assert.equal((await review(branchToken, leave.body.data.id)).status, 200);
        assert.equal(
          (await request<WorkWeek>(branchWeek, { token: branchToken })).body.data.coverageGaps
            .length,
          1,
        );
        const replacement = await request(
          root + '/requests/' + leave.body.data.id + '/replacement',
          body(
            branchToken,
            {
              ...branchScope,
              replacementUserId: binh.id,
            },
            'PATCH',
          ),
        );

        assert.equal(replacement.status, 200, JSON.stringify(replacement.body));
        assert.equal(
          (await request<WorkWeek>(branchWeek, { token: branchToken })).body.data.coverageGaps
            .length,
          0,
        );

        const past = date(-2);
        const at = (time: string) => new Date(past + 'T' + time + ':00+07:00');

        await prisma.employeeSchedule.create({
          data: {
            businessId,
            branchId: branch.id,
            userId: ann.id,
            workDate: new Date(past),
            startsAt: at('08:00'),
            endsAt: at('12:00'),
          },
        });
        await prisma.staffAttendance.create({
          data: {
            businessId,
            branchId: branch.id,
            userId: ann.id,
            workDate: new Date(past),
            checkedInAt: at('08:30'),
            checkedOutAt: at('11:00'),
          },
        });
        assert.equal((await create(annToken, { kind: 'LATE', workDate: past })).status, 400);
        const late = await create(annToken, { kind: 'LATE', workDate: past, reason: 'Xe hỏng' });
        const pastLeave = await create(annToken, {
          kind: 'LEAVE',
          workDate: past,
          startTime: '11:00',
          endTime: '11:30',
          reason: 'Khám bệnh',
        });

        assert.equal(late.status, 201, JSON.stringify(late.body));
        assert.equal(pastLeave.status, 201, JSON.stringify(pastLeave.body));
        const reportPath =
          root + '/monthly?' + new URLSearchParams({ ...branchScope, month: past.slice(0, 7) });
        const report = async () => {
          const result = await request<Monthly>(reportPath, { token: branchToken });

          assert.equal(result.status, 200, JSON.stringify(result.body));
          const item = result.body.data.employees
            .find(({ id }) => id === ann.id)
            ?.days.find(({ day }) => day === past);

          assert.ok(item);

          return item.hours;
        };

        assert.equal((await report()).pendingMinutes, 60);
        assert.equal((await review(branchToken, late.body.data.id)).status, 200);
        assert.equal((await review(branchToken, pastLeave.body.data.id)).status, 200);
        const totals = await report();

        assert.equal(totals.workedMinutes, 150);
        assert.equal(totals.excusedMinutes, 60);
        assert.equal(totals.unexcusedMinutes, 30);
        assert.equal(totals.pendingMinutes, 0);
        assert.equal((await request(reportPath, { token: warehouseToken })).status, 403);
      },
    );

    await context.test(
      'staff attendance and schedule requests stay scoped to the signed-in employee',
      async (scope) => {
        const { businessId } = authA.user;
        const branch = await prisma.branch.findFirstOrThrow({ where: { businessId } });
        const role = await prisma.role.findFirstOrThrow({ where: { businessId, code: 'SALES' } });
        const manager = await prisma.user.findUniqueOrThrow({ where: { id: authA.user.id } });
        const staff = await prisma.user.create({
          data: {
            businessId,
            branchId: branch.id,
            roleId: role.id,
            username: `staff_${suffix.toLowerCase()}`,
            fullName: 'Test employee',
            passwordHash: manager.passwordHash,
          },
        });
        const scheduleIds: string[] = [];

        scope.after(async () => {
          await prisma.staffAttendance.deleteMany({ where: { businessId, userId: staff.id } });
          await prisma.staffScheduleRequest.deleteMany({ where: { businessId, userId: staff.id } });
          await prisma.employeeSchedule.deleteMany({ where: { businessId, userId: staff.id } });
          await prisma.employeeSchedule.deleteMany({ where: { id: { in: scheduleIds } } });
          await prisma.authSession.deleteMany({ where: { userId: staff.id } });
          await prisma.auditLog.deleteMany({ where: { businessId, actorUserId: staff.id } });
          await prisma.user.delete({ where: { id: staff.id } });
        });
        const createSchedule = async (userId: string, day: string) => {
          const shift = await prisma.employeeSchedule.create({
            data: {
              businessId,
              userId,
              branchId: branch.id,
              workDate: new Date(day),
              startsAt: new Date(`${day}T08:00:00+07:00`),
              endsAt: new Date(`${day}T12:00:00+07:00`),
            },
          });

          scheduleIds.push(shift.id);

          return shift;
        };
        const own = await createSchedule(staff.id, '2026-11-29');

        await createSchedule(staff.id, '2026-11-30');
        await createSchedule(manager.id, '2026-11-29');

        const signedIn = await login(staff.username, firstPassword);

        assert.equal(signedIn.status, 200, JSON.stringify(signedIn.body));
        const token = signedIn.body.data.accessToken;
        const route = '/employee-schedules/me?from=2026-11-29&to=2026-11-29';
        const selected = await request<{ id: string; userId: string }[]>(route, { token });

        assert.equal(selected.status, 200, JSON.stringify(selected.body));
        assert.deepEqual(
          selected.body.data.map(({ id, userId }) => ({ id, userId })),
          [{ id: own.id, userId: staff.id }],
        );
        assert.equal((await request(route)).status, 401);
        assert.equal((await request('/employee-schedules', { token })).status, 403);
        assert.equal((await request(`${route}&userId=${manager.id}`, { token })).status, 400);

        const attendance = '/staff/attendance';

        type Attendance = { id: string; checkedInAt: string; checkedOutAt: string | null };
        type CalendarHoliday = { id: string; isActive: boolean; source: string };
        type AttendanceHistory = { records: Attendance[]; holidays: { id: string }[] };
        const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
        const previousDay = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10);
        const history = `${attendance}?from=${previousDay}&to=${today}`;
        const missed = await prisma.staffAttendance.create({
          data: {
            businessId,
            userId: staff.id,
            workDate: new Date(previousDay),
            checkedInAt: new Date(`${previousDay}T08:00:00+07:00`),
          },
        });

        assert.equal((await request(history)).status, 401);
        assert.equal(
          (await request(`${attendance}?from=${today}&to=${previousDay}`, { token })).status,
          400,
        );
        assert.equal((await request(`${attendance}/today`)).status, 401);
        assert.equal((await request<null>(`${attendance}/today`, { token })).body.data, null);
        assert.equal(
          (await request(`${attendance}/${missed.id}/check-out`, { method: 'POST', token })).status,
          409,
        );
        const [arrived, duplicate] = await Promise.all(
          Array.from({ length: 2 }, () =>
            request<Attendance>(`${attendance}/check-in`, { method: 'POST', token }),
          ),
        );

        assert.equal(arrived!.status, 200, JSON.stringify(arrived!.body));
        assert.deepEqual(duplicate!.body.data, arrived!.body.data);
        assert.ok(
          Math.abs(Date.now() - new Date(arrived!.body.data.checkedInAt).getTime()) < 60000,
        );
        const checkOut = `${attendance}/${arrived!.body.data.id}/check-out`;
        const workingStaff = () =>
          request<{ text: string }>('/management-assistant/questions', {
            method: 'POST',
            token: authA.accessToken,
            body: { question: 'Có mấy nhân viên đang làm?' },
          });
        const checkedIn = await workingStaff();

        assert.equal(checkedIn.status, 200, JSON.stringify(checkedIn.body));
        assert.match(checkedIn.body.data.text, /: 1\/\d+ nhân viên/);

        assert.equal(
          (await request(checkOut, { token: authA.accessToken, method: 'POST' })).status,
          404,
        );
        const left = await request<Attendance>(checkOut, { method: 'POST', token });

        assert.equal(left.status, 200, JSON.stringify(left.body));
        assert.ok(left.body.data.checkedOutAt);
        assert.match((await workingStaff()).body.data.text, /: 0\/\d+ nhân viên/);
        assert.deepEqual(
          (await request<Attendance>(`${attendance}/today`, { token })).body.data,
          left.body.data,
        );

        const nightDay = '2040-05-12';
        const session = await prisma.authSession.findFirstOrThrow({
          where: { userId: staff.id, revokedAt: null },
        });
        const principal = {
          businessId,
          userId: staff.id,
          branchId: branch.id,
          sessionId: session.id,
          permissions: [],
          workLocation: { kind: 'branches' as const, id: branch.id, name: branch.name },
        };

        await prisma.employeeSchedule.create({
          data: {
            businessId,
            userId: staff.id,
            branchId: branch.id,
            workDate: new Date(nightDay),
            startsAt: new Date(nightDay + 'T22:00:00+07:00'),
            endsAt: new Date('2040-05-13T06:00:00+07:00'),
          },
        });
        const staffWorkspace = module.get(StaffWorkspaceService);

        scope.mock.timers.enable({ apis: ['Date'], now: new Date('2040-05-13T00:30:00+07:00') });

        try {
          const nightAttendance = await staffWorkspace.checkIn(principal);

          assert.equal(nightAttendance.workDate.toISOString().slice(0, 10), nightDay);
          assert.equal((await staffWorkspace.getAttendance(principal))?.id, nightAttendance.id);
          assert.ok((await staffWorkspace.checkOut(principal, nightAttendance.id)).checkedOutAt);
          assert.equal((await staffWorkspace.checkIn(principal)).id, nightAttendance.id);
        } finally {
          scope.mock.timers.reset();
        }

        const adminToken = authA.accessToken;
        const syncPath = '/holidays/sync-vietnam';

        assert.equal((await request('/holidays', { token })).status, 403);
        assert.equal((await request(syncPath, { method: 'POST', token })).status, 403);
        const sync = () =>
          request<{ year: number; added: number }>(syncPath, { method: 'POST', token: adminToken });
        const firstSync = await sync();

        assert.equal(firstSync.status, 200, JSON.stringify(firstSync.body));
        assert.equal(firstSync.body.data.added, 1);
        const synced = await prisma.holiday.findFirstOrThrow({
          where: { businessId, name: 'Ngày lễ đồng bộ ' + suffix },
        });

        assert.equal(synced.source, 'GOOGLE_CALENDAR');
        scope.after(async () => {
          await prisma.holiday.deleteMany({ where: { businessId, name: synced.name } });
        });

        const holidayName = `Attendance holiday ${suffix}`;
        const holiday = await request<CalendarHoliday>('/holidays', {
          method: 'POST',
          token: adminToken,
          body: { name: holidayName, holidayDate: previousDay },
        });

        assert.equal(holiday.status, 201, JSON.stringify(holiday.body));
        assert.equal(holiday.body.data.isActive, true);
        assert.equal(holiday.body.data.source, 'MANUAL');
        const holidayId = holiday.body.data.id;

        scope.after(async () => {
          await prisma.holiday.delete({ where: { id: holidayId } });
        });

        const resync = await sync();

        assert.equal(resync.status, 200, JSON.stringify(resync.body));
        assert.equal(resync.body.data.added, 1);
        assert.equal(await prisma.holiday.findUnique({ where: { id: synced.id } }), null);
        const replacement = await prisma.holiday.findFirstOrThrow({
          where: { businessId, name: synced.name, source: 'GOOGLE_CALENDAR' },
        });

        assert.equal(replacement.isActive, true);
        assert.equal(
          (await prisma.holiday.findUniqueOrThrow({ where: { id: holidayId } })).source,
          'MANUAL',
        );

        const calendar = await request<AttendanceHistory>(history, { token });

        assert.equal(calendar.status, 200, JSON.stringify(calendar.body));
        assert.deepEqual(
          calendar.body.data.records.map(({ id }) => id),
          [missed.id, left.body.data.id],
        );
        assert.equal(calendar.body.data.records[0]?.checkedOutAt, null);
        assert.ok(calendar.body.data.holidays.some(({ id }) => id === holidayId));
        const managerCalendar = await request<AttendanceHistory>(history, { token: adminToken });

        assert.ok(managerCalendar.body.data.records.every(({ id }) => id !== missed.id));

        const holidayPath = `/holidays/${holidayId}`;
        const switchHoliday = (isActive: boolean) =>
          request<CalendarHoliday>(holidayPath, {
            method: 'PATCH',
            token: adminToken,
            body: { isActive },
          });
        const disabled = await switchHoliday(false);

        assert.equal(disabled.status, 200, JSON.stringify(disabled.body));
        assert.equal(disabled.body.data.isActive, false);
        const holidayFilter = `/holidays?from=${previousDay}&to=${previousDay}&keyword=${encodeURIComponent(holidayName)}`;
        const inactive = await request<CalendarHoliday[]>(`${holidayFilter}&isActive=false`, {
          token: adminToken,
        });

        assert.deepEqual(
          inactive.body.data.map(({ id }) => id),
          [holidayId],
        );
        assert.deepEqual(
          (
            await request<CalendarHoliday[]>(`${holidayFilter}&isActive=true`, {
              token: adminToken,
            })
          ).body.data,
          [],
        );
        const calendarAfterDisable = await request<AttendanceHistory>(history, { token });

        assert.ok(calendarAfterDisable.body.data.holidays.every(({ id }) => id !== holidayId));
        assert.equal((await switchHoliday(true)).body.data.isActive, true);
        const calendarAfterEnable = await request<AttendanceHistory>(history, { token });

        assert.ok(calendarAfterEnable.body.data.holidays.some(({ id }) => id === holidayId));

        const requests = '/staff/schedule-requests';
        const day = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
        const draft = { workDate: day, startTime: '09:00', endTime: '11:00' };

        type ShiftRequest = { id: string; status: string; note?: string };
        const created = await request<ShiftRequest>(requests, {
          token,
          method: 'POST',
          body: draft,
        });

        assert.equal(created.status, 201, JSON.stringify(created.body));
        assert.equal(created.body.data.status, 'PENDING');
        assert.equal((await request(requests, { token, method: 'POST', body: draft })).status, 409);
        assert.equal((await request(`${requests}/review`, { token })).status, 403);
        assert.deepEqual(
          (await request<ShiftRequest[]>(requests, { token: authA.accessToken })).body.data,
          [],
        );
        assert.deepEqual(
          (await request<ShiftRequest[]>(`${requests}/review`, { token: authB.accessToken })).body
            .data,
          [],
        );

        const requestPath = `${requests}/${created.body.data.id}`;
        const changed = await request<ShiftRequest>(requestPath, {
          token,
          method: 'PATCH',
          body: { ...draft, note: 'Updated request' },
        });

        assert.equal(changed.status, 200, JSON.stringify(changed.body));
        assert.equal(changed.body.data.note, 'Updated request');
        const review = (reviewer: string) =>
          request<ShiftRequest>(`${requestPath}/review`, {
            token: reviewer,
            method: 'PATCH',
            body: { status: 'APPROVED' },
          });

        assert.equal((await review(token)).status, 403);
        assert.equal((await review(authB.accessToken)).status, 404);
        const pending = await request<ShiftRequest[]>(`${requests}/review`, {
          token: authA.accessToken,
        });

        assert.deepEqual(
          pending.body.data.map(({ id }) => id),
          [created.body.data.id],
        );
        const approved = await review(authA.accessToken);

        assert.equal(approved.status, 200, JSON.stringify(approved.body));
        assert.equal(approved.body.data.status, 'APPROVED');
        assert.equal((await review(authA.accessToken)).status, 409);
        assert.equal((await request(requestPath, { token, method: 'DELETE' })).status, 409);

        for (const [endpoint, accessToken] of [
          ['/employee-schedules/me', token],
          ['/employee-schedules', authA.accessToken],
        ] as const) {
          const schedule = await request<{ userId: string; startsAt: string }[]>(
            `${endpoint}?from=${day}&to=${day}`,
            { token: accessToken },
          );

          assert.equal(schedule.status, 200, JSON.stringify(schedule.body));
          assert.deepEqual(
            schedule.body.data.map(({ userId, startsAt }) => ({ userId, startsAt })),
            [{ userId: staff.id, startsAt: `${day}T02:00:00.000Z` }],
          );
        }

        const second = await request<ShiftRequest>(requests, {
          token,
          method: 'POST',
          body: { ...draft, startTime: '13:00', endTime: '15:00' },
        });

        assert.equal(second.status, 201, JSON.stringify(second.body));
        const withdrawn = await request<ShiftRequest>(`${requests}/${second.body.data.id}`, {
          token,
          method: 'DELETE',
        });

        assert.equal(withdrawn.status, 200, JSON.stringify(withdrawn.body));
        assert.equal(withdrawn.body.data.status, 'WITHDRAWN');
      },
    );

    await context.test(
      'POS checkout rolls back on price and stock errors and posts a cash sale once',
      async () => {
        const businessId = authA.user.businessId;
        const settings = await prisma.businessSetting.findUniqueOrThrow({ where: { businessId } });
        const warehouse = await prisma.warehouse.findFirstOrThrow({
          where: { businessId, branches: { code: 'MAIN' } },
        });

        assert.ok(warehouse.branchId);
        const product = await prisma.product.create({
          data: {
            businessId,
            code: 'POS-TEST',
            name: 'POS test product',
            unit: 'item',
            sellingPrice: '25000',
          },
        });
        const inventory = await prisma.inventory.create({
          data: {
            businessId,
            warehouseId: warehouse.id,
            productId: product.id,
            quantity: '3',
            averageCost: '5000',
          },
        });

        await prisma.inventoryTransaction.create({
          data: {
            businessId,
            warehouseId: warehouse.id,
            productId: product.id,
            createdBy: authA.user.id,
            type: 'ADJUSTMENT_IN',
            quantity: '3',
            unitCost: '5000',
            referenceType: 'OPENING',
            referenceId: inventory.id,
            operationKey: `opening:${inventory.id}`,
          },
        });
        const otherBranch = await prisma.branch.create({
          data: { businessId, code: 'POS-OTHER', name: 'Other branch' },
        });
        const otherWarehouse = await prisma.warehouse.findUniqueOrThrow({
          where: { id: otherBranch.id },
        });

        await prisma.inventory.create({
          data: {
            businessId,
            warehouseId: otherWarehouse.id,
            productId: product.id,
            quantity: '5',
          },
        });
        const requestId = randomUUID();
        const body = {
          requestId,
          branchId: warehouse.branchId,
          warehouseId: warehouse.id,
          items: [{ productId: product.id, quantity: '2' }],
          expectedTotal: '50000',
          receivedAmount: '60000',
          promotionIds: [] as string[],
        };
        const pay = (override: Partial<typeof body> = {}) =>
          request('/pos/checkout', {
            method: 'POST',
            token: authA.accessToken,
            body: { ...body, ...override },
          });
        const search = await request<
          { id: string; availableQuantity: string; branchQuantity: string; totalQuantity: string }[]
        >(
          `/pos/products/search?keyword=POS-TEST&warehouseId=${warehouse.id}&branchId=${warehouse.branchId}`,
          { token: authA.accessToken },
        );

        assert.equal(search.status, 200, JSON.stringify(search.body));
        assert.equal(search.body.data[0]?.availableQuantity, '3');
        assert.equal(search.body.data[0]?.branchQuantity, '3');
        assert.equal(search.body.data[0]?.totalQuantity, '8');
        await prisma.inventory.update({
          where: { id: inventory.id },
          data: { reservedQuantity: '1' },
        });
        const availability = await request<{ id: string; availableQuantity: string }[]>(
          `/pos/products/search?productId=${product.id}&warehouseId=${warehouse.id}&limit=1`,
          { token: authA.accessToken },
        );

        assert.equal(availability.status, 200, JSON.stringify(availability.body));
        assert.equal(availability.body.data[0]?.id, product.id);
        assert.equal(availability.body.data[0]?.availableQuantity, '2');
        assert.equal((await pay({ expectedTotal: '1' })).body.code, 'PRICE_CHANGED');
        const overriddenItems = [{ ...body.items[0]!, unitPrice: '1' }];

        assert.equal((await pay({ items: overriddenItems })).status, 400);
        await prisma.businessSetting.update({
          where: { businessId },
          data: { allowNegativeStock: true },
        });
        assert.equal(
          (
            await pay({
              items: [{ productId: product.id, quantity: '3' }],
              expectedTotal: '75000',
              receivedAmount: '75000',
            })
          ).body.code,
          'INSUFFICIENT_STOCK',
        );
        await prisma.businessSetting.update({
          where: { businessId },
          data: { allowNegativeStock: settings.allowNegativeStock },
        });
        assert.equal(await prisma.order.count({ where: { id: requestId } }), 0);
        assert.equal(await prisma.payment.count({ where: { orderId: requestId } }), 0);

        const createPromotion = (details: Record<string, unknown>) =>
          request<{ id: string }>('/promotions', {
            method: 'POST',
            token: authA.accessToken,
            body: {
              name: 'POS voucher test',
              discountType: 'PERCENTAGE',
              discountValue: '10',
              maxDiscountAmount: null,
              allowStacking: true,
              startAt: new Date(Date.now() - 60_000).toISOString(),
              endAt: new Date(Date.now() + 300_000).toISOString(),
              ...details,
            },
          });
        const productVoucher = await createPromotion({
          scope: 'PRODUCT',
          productIds: [product.id],
          branchIds: [warehouse.branchId],
        });
        const systemVoucher = await createPromotion({
          scope: 'ALL',
          discountType: 'FIXED_AMOUNT',
          discountValue: '5000',
          minOrderAmount: '55000',
        });

        assert.equal(productVoucher.status, 201, JSON.stringify(productVoucher.body));
        assert.equal(systemVoucher.status, 201, JSON.stringify(systemVoucher.body));
        const preview = (items: typeof body.items, promotionIds: string[] = []) =>
          request<{
            vouchers: { id: string; branchSpecific: boolean; reason: string | null }[];
            totalAmount: string;
            selectionError: string | null;
          }>('/pos/vouchers/preview', {
            method: 'POST',
            token: authA.accessToken,
            body: { branchId: body.branchId, items, promotionIds },
          });
        const emptyCart = await preview([]);
        const belowMinimum = await preview(body.items, [systemVoucher.body.data.id]);

        assert.equal(emptyCart.status, 200, JSON.stringify(emptyCart.body));
        assert.deepEqual(emptyCart.body.data.vouchers, []);
        assert.equal(belowMinimum.status, 200, JSON.stringify(belowMinimum.body));
        const unavailableVoucher = belowMinimum.body.data.vouchers.find(
          ({ id }) => id === systemVoucher.body.data.id,
        );

        assert.ok(unavailableVoucher?.reason);
        assert.ok(belowMinimum.body.data.selectionError);
        assert.equal(
          belowMinimum.body.data.vouchers.find(({ id }) => id === productVoucher.body.data.id)
            ?.branchSpecific,
          true,
        );

        await prisma.product.update({
          where: { id: product.id },
          data: { sellingPrice: '30000.25' },
        });
        const discountedCart = {
          items: body.items,
          expectedTotal: '49000',
          receivedAmount: '59000',
          promotionIds: [productVoucher.body.data.id, systemVoucher.body.data.id],
        };
        const quote = await preview(discountedCart.items, discountedCart.promotionIds);

        assert.equal(quote.status, 200, JSON.stringify(quote.body));
        assert.equal(quote.body.data.totalAmount, '49000');
        assert.equal(
          quote.body.data.vouchers.find(({ id }) => id === systemVoucher.body.data.id)?.reason,
          null,
        );
        const results = await Promise.all([pay(discountedCart), pay(discountedCart)]);

        for (const result of results) {
          assert.equal(result.status, 200, JSON.stringify(result.body));
          assert.equal(result.body.data.status, 'COMPLETED');
          assert.equal(result.body.data.receivedAmount, '59000');
          assert.equal(result.body.data.changeAmount, '10000');
        }

        const payments = await prisma.payment.findMany({ where: { orderId: requestId } });
        const savedLine = await prisma.orderItem.findFirstOrThrow({
          where: { orderId: requestId },
        });
        const stock = await prisma.inventory.findUniqueOrThrow({ where: { id: inventory.id } });

        assert.equal(payments.length, 1);
        assert.equal(savedLine.unitPrice.toString(), '30000.25');
        assert.equal(savedLine.priceOverridden, false);
        assert.equal(payments[0]?.amount.toString(), '49000');
        assert.equal(payments[0]?.changeAmount?.toString(), '10000');
        assert.equal(stock.quantity.toString(), '1');
        const invoice = await prisma.invoice.findFirstOrThrow({
          where: { businessId, orderId: requestId },
        });

        assert.equal(invoice.status, 'ISSUED');
        assert.equal(invoice.totalAmount.toString(), '49000');
        assert.equal(invoice.roundingAdjustment.toString(), '-0.45');
        assert.deepEqual(invoice.buyerSnapshot, {
          code: 'KH_VANGLAI',
          name: 'Khách vãng lai',
          gender: 'OTHER',
        });
        assert.equal(results[0]?.body.data.invoiceNo, invoice.invoiceNo);
        const askInvoice = (token: string) =>
          request<{ status: string; text: string }>('/management-assistant/questions', {
            method: 'POST',
            token,
            body: { question: `Hóa đơn bán hàng ${invoice.invoiceNo} có trạng thái gì?` },
          });
        const foundInvoice = await askInvoice(authA.accessToken);
        const foreignInvoice = await askInvoice(authB.accessToken);

        assert.equal(foundInvoice.status, 200, JSON.stringify(foundInvoice.body));
        assert.equal(foundInvoice.body.data.status, 'answered');
        assert.match(foundInvoice.body.data.text, /Đã phát hành/);
        assert.equal(foreignInvoice.body.data.status, 'insufficient');

        const guestList = await request<{ id: string; orderCount: number; totalSpent: number }[]>(
          '/customers?keyword=KH_VANGLAI&minSpent=49000&maxSpent=49000',
          { token: authA.accessToken },
        );

        assert.equal(guestList.status, 200, JSON.stringify(guestList.body));
        assert.equal(guestList.body.data.length, 1);
        const guest = guestList.body.data[0]!;

        assert.equal(guest.orderCount, 1);
        assert.equal(guest.totalSpent, 49000);
        const counterOrder = await prisma.order.findUniqueOrThrow({
          where: { id: requestId },
          include: { branches: { select: { address: true } }, deliveries: true },
        });

        assert.equal(counterOrder.customerId, guest.id);
        assert.equal(counterOrder.channel, 'POS');
        assert.equal(counterOrder.scheduledAt, null);
        assert.equal(counterOrder.deliveries, null);

        const counterDetail = await request<{ customerName: string; branchAddress: string | null }>(
          `/orders/${requestId}`,
          { token: authA.accessToken },
        );

        assert.equal(counterDetail.status, 200);
        assert.equal(counterDetail.body.data.customerName, 'Khách vãng lai');
        assert.equal(counterDetail.body.data.branchAddress, counterOrder.branches.address);

        const posList = await request<{ id: string }[]>(
          '/orders?orderType=POS&keyword=' + encodeURIComponent(counterOrder.code),
          { token: authA.accessToken },
        );
        const pickupList = await request<{ id: string }[]>(
          '/orders?orderType=PICKUP&keyword=' + encodeURIComponent(counterOrder.code),
          { token: authA.accessToken },
        );

        assert.equal(posList.status, 200);
        assert.ok(posList.body.data.some(({ id }) => id === requestId));
        assert.equal(pickupList.status, 200);
        assert.deepEqual(pickupList.body.data, []);

        const guestOrders = await request<
          {
            id: string;
            branchName: string;
            items: { itemName: string }[];
            paymentMethods: string[];
          }[]
        >('/customers/' + guest.id + '/orders', { token: authA.accessToken });

        assert.equal(guestOrders.status, 200, JSON.stringify(guestOrders.body));
        assert.equal(guestOrders.body.data[0]?.id, requestId);
        assert.ok(guestOrders.body.data[0]?.branchName);
        assert.equal(guestOrders.body.data[0]?.items[0]?.itemName, savedLine.itemName);
        assert.deepEqual(guestOrders.body.data[0]?.paymentMethods, ['CASH']);
        assert.equal(
          (await request('/customers/' + guest.id + '/orders', { token: authB.accessToken }))
            .status,
          404,
        );

        const takeaway = await request<
          {
            id: string;
            orderSummary: { channel: string; payments: { receivedAmount: string }[] };
          }[]
        >('/invoices?fulfillmentType=TAKEAWAY', { token: authA.accessToken });
        const pickup = await request<{ id: string }[]>('/invoices?fulfillmentType=PICKUP', {
          token: authA.accessToken,
        });

        assert.equal(takeaway.status, 200, JSON.stringify(takeaway.body));
        assert.equal(
          takeaway.body.data.find(({ id }) => id === invoice.id)?.orderSummary.payments[0]
            ?.receivedAmount,
          '59000',
        );
        assert.equal(pickup.status, 200, JSON.stringify(pickup.body));
        assert.equal(
          pickup.body.data.some(({ id }) => id === invoice.id),
          false,
        );
        const usagePath = `/promotions/${systemVoucher.body.data.id}/usage?page=1&limit=1`;
        const usage = await request<{ orderId: string; totalAmount: string }[]>(usagePath, {
          token: authA.accessToken,
        });
        const detail = await request<{ usageCount: number }>(
          `/promotions/${systemVoucher.body.data.id}`,
          { token: authA.accessToken },
        );

        assert.equal(usage.status, 200, JSON.stringify(usage.body));
        assert.equal(usage.body.data.length, 1);
        assert.equal(usage.body.data[0]?.orderId, requestId);
        assert.equal(usage.body.data[0]?.totalAmount, '49000');
        assert.equal(detail.status, 200, JSON.stringify(detail.body));
        assert.equal(detail.body.data.usageCount, 1);
        assert.equal((await request(usagePath, { token: authB.accessToken })).status, 404);

        const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
          invoice.issuedAt!,
        );

        await prisma.order.update({
          where: { id: requestId },
          data: {
            orderDate: new Date(invoice.issuedAt!.getTime() - 86_400_000),
            createdAt: invoice.issuedAt!,
          },
        });
        type SalesGroup = { key: string | null; name?: string; count: number; amount: string };
        const scope = `from=${day}&to=${day}&warehouseId=${warehouse.id}`;
        const auth = { token: authA.accessToken };
        const [sales, employees, customers, inventoryReport, cashflow, otherCashflow] =
          await Promise.all([
            request<{ daily: SalesGroup[] }>(`/reports/sales?${scope}`, auth),
            request<SalesGroup[]>(`/reports/employees?${scope}`, auth),
            request<SalesGroup[]>(`/reports/customers?${scope}`, auth),
            request<{ stockValue: string; historical: boolean }>(
              `/reports/inventory?to=${day}&warehouseId=${warehouse.id}`,
              auth,
            ),
            request<{ inflow: string }>(`/reports/cashflow?${scope}`, auth),
            request<{ inflow: string }>(
              `/reports/cashflow?from=${day}&to=${day}&warehouseId=${otherWarehouse.id}`,
              auth,
            ),
          ]);

        for (const report of [
          sales,
          employees,
          customers,
          inventoryReport,
          cashflow,
          otherCashflow,
        ]) {
          assert.equal(report.status, 200, JSON.stringify(report.body));
        }

        assert.deepEqual(sales.body.data.daily, [{ key: day, count: 1, amount: '49000' }]);
        assert.equal(employees.body.data[0]?.name, authA.user.fullName);
        assert.equal(customers.body.data[0]?.name, 'Khách vãng lai');
        assert.equal(inventoryReport.body.data.historical, true);
        assert.equal(inventoryReport.body.data.stockValue, '5000');
        assert.equal(cashflow.body.data.inflow, '49000');
        assert.equal(otherCashflow.body.data.inflow, '0');

        const orderLine = await prisma.orderItem.findFirstOrThrow({
          where: { orderId: requestId },
        });
        const returned = await prisma.saleReturn.create({
          data: {
            businessId,
            orderId: requestId,
            warehouseId: otherWarehouse.id,
            createdBy: authA.user.id,
            code: 'REPORT-RETURN',
            reason: 'Return received at another warehouse',
            status: 'RECEIVED',
            receivedAt: invoice.issuedAt,
          },
        });

        await prisma.returnItem.create({
          data: {
            businessId,
            returnId: returned.id,
            orderId: requestId,
            orderItemId: orderLine.id,
            quantity: 1,
            condition: 'RESALABLE',
            refundAmount: 0,
          },
        });

        const foreignWarehouse = await prisma.warehouse.findFirstOrThrow({
          where: { businessId: authB.user.businessId },
        });
        const cases = [
          { filter: '', expected: 1 },
          { filter: `&branchId=${warehouse.branchId}`, expected: 1 },
          { filter: `&warehouseId=${warehouse.id}`, expected: 1 },
          { filter: `&branchId=${otherBranch.id}`, expected: 0 },
          { filter: `&warehouseId=${otherWarehouse.id}`, expected: 0 },
          { filter: `&warehouseId=${foreignWarehouse.id}`, expected: 0 },
        ];

        const { completedAt } = await prisma.order.findUniqueOrThrow({
          where: { id: requestId },
          select: { completedAt: true },
        });
        const localHour = (completedAt!.getUTCHours() + 7) % 24;

        type RevenuePoint = {
          date: string;
          orders: number;
          revenue: string;
          refunds: string;
          netRevenue: string;
        };

        for (const { filter, expected } of cases) {
          const [
            scopedSales,
            scopedCashflow,
            stock,
            products,
            orderStatuses,
            productRevenue,
            customers,
            hourlyRevenue,
          ] = await Promise.all([
            request<{
              completedOrders: number;
              recoveredCost: string;
              returnedOrders: number;
              purchasingCustomers: number;
              dailyRevenue: {
                date: string;
                orders: number;
                revenue: string;
                refunds: string;
                netRevenue: string;
              }[];
            }>(`/reports/sales?from=${day}&to=${day}${filter}`, auth),
            request<{ inflow: string }>(`/reports/cashflow?from=${day}&to=${day}${filter}`, auth),
            request<{ stockValue: string }>(`/reports/inventory?to=${day}${filter}`, auth),
            request<{ code: string; quantity: string }[]>(
              `/reports/products?from=${day}&to=${day}${filter}`,
              auth,
            ),
            request<{ status: string; count: number; amount: string }[]>(
              `/reports/order-status?from=${day}&to=${day}${filter}`,
              auth,
            ),
            request<{ name: string; quantity: string; revenue: string }[]>(
              `/reports/product-revenue?from=${day}&to=${day}${filter}`,
              auth,
            ),
            request<{ name: string; count: number; amount: string }[]>(
              `/reports/customers?from=${day}&to=${day}${filter}`,
              auth,
            ),
            request<RevenuePoint[]>(
              `/dashboard/revenue?from=${day}&to=${day}${filter}&granularity=hour`,
              auth,
            ),
          ]);

          for (const scopedReport of [
            scopedSales,
            scopedCashflow,
            stock,
            products,
            orderStatuses,
            productRevenue,
            customers,
            hourlyRevenue,
          ]) {
            assert.equal(scopedReport.status, 200, JSON.stringify(scopedReport.body));
          }

          assert.equal(scopedSales.body.data.completedOrders, expected, filter);
          assert.equal(scopedSales.body.data.returnedOrders, expected, filter);
          assert.equal(scopedSales.body.data.purchasingCustomers, 0, filter);
          assert.equal(scopedSales.body.data.recoveredCost, expected ? '5000' : '0', filter);
          assert.deepEqual(
            scopedSales.body.data.dailyRevenue,
            expected
              ? [
                  {
                    date: day,
                    orders: 1,
                    revenue: '49000.45',
                    refunds: '0',
                    netRevenue: '49000.45',
                  },
                ]
              : [],
            filter,
          );
          assert.deepEqual(
            hourlyRevenue.body.data,
            scopedSales.body.data.dailyRevenue.map((row) => ({
              ...row,
              date: `${day}T${String(localHour).padStart(2, '0')}:00`,
            })),
            filter,
          );
          assert.deepEqual(
            productRevenue.body.data.map(({ name, quantity, revenue }) => ({
              name,
              quantity,
              revenue,
            })),
            expected ? [{ name: product.name, quantity: '1', revenue: '49000.45' }] : [],
            filter,
          );
          assert.deepEqual(
            customers.body.data.map(({ name, count, amount }) => ({ name, count, amount })),
            expected ? [{ name: 'Khách vãng lai', count: 1, amount: '49000' }] : [],
            filter,
          );
          assert.equal(scopedCashflow.body.data.inflow, expected ? '49000' : '0', filter);
          assert.equal(stock.body.data.stockValue, expected ? '5000' : '0', filter);
          assert.deepEqual(
            orderStatuses.body.data,
            expected ? [{ status: 'COMPLETED', count: 1, amount: '49000' }] : [],
            filter,
          );
          assert.equal(
            products.body.data.find((item) => item.code === product.code)?.quantity,
            expected ? '2' : '0',
            filter,
          );
        }

        const invalidScope = await request(
          `/reports/order-status?from=${day}&branchId=invalid`,
          auth,
        );

        assert.equal(invalidScope.status, 400);
        assert.equal(invalidScope.body.code, 'VALIDATION_ERROR');
        assert.ok(invalidScope.body.details?.some((detail) => detail.includes('branchId')));

        const dateFilter = `from=${day}&to=${day}&branchId=${warehouse.branchId}`;
        const [branchEmployees, revenueLedger, cashLedger, cashMismatch, reconciliation] =
          await Promise.all([
            request<{ name: string; count: number; amount: string }[]>(
              `/reports/employees?${dateFilter}`,
              auth,
            ),
            request<{
              total: number;
              rows: { type: string }[];
              totals: { net: string; salesCost: string };
            }>(`/reports/revenue-ledger?${dateFilter}&limit=1`, auth),
            request<{ total: number; totals: { income: string; expense: string } }>(
              `/reports/cash-ledger?${dateFilter}&source=sales&type=INCOME&fund=cash&category=order_collection`,
              auth,
            ),
            request<{ total: number }>(
              `/reports/cash-ledger?${dateFilter}&source=supplier&fund=bank`,
              auth,
            ),
            request<{
              pendingBank: { count: number };
              overpaid: { count: number };
              owner: { net: string };
            }>(`/reports/money-reconciliation?branchId=${warehouse.branchId}`, auth),
          ]);

        for (const report of [
          branchEmployees,
          revenueLedger,
          cashLedger,
          cashMismatch,
          reconciliation,
        ]) {
          assert.equal(report.status, 200, JSON.stringify(report.body));
        }

        assert.equal(branchEmployees.body.data[0]?.count, 1);
        assert.equal(branchEmployees.body.data[0]?.amount, '49000');
        assert.equal(revenueLedger.body.data.rows.length, 1);
        assert.equal(revenueLedger.body.data.total, 2);
        assert.equal(revenueLedger.body.data.totals.net, '49000.45');
        assert.equal(revenueLedger.body.data.totals.salesCost, '5000');
        assert.equal(cashLedger.body.data.total, 1);
        assert.deepEqual(cashLedger.body.data.totals, {
          income: '49000',
          expense: '0',
          net: '49000',
        });
        assert.equal(cashMismatch.body.data.total, 0);
        assert.equal(reconciliation.body.data.pendingBank.count, 0);
        assert.equal(reconciliation.body.data.overpaid.count, 0);
        assert.equal(reconciliation.body.data.owner.net, '0');

        const currentStock = await request<{
          historical: boolean;
          items: {
            productName: string;
            productCode: string;
            warehouseName: string;
            quantity: string;
          }[];
        }>(`/reports/inventory?warehouseId=${warehouse.id}`, auth);

        assert.equal(currentStock.status, 200, JSON.stringify(currentStock.body));
        assert.equal(currentStock.body.data.historical, false);
        assert.equal(currentStock.body.data.items.length, 1);
        assert.equal(currentStock.body.data.items[0]?.productName, product.name);
        assert.equal(currentStock.body.data.items[0]?.productCode, product.code);
        assert.equal(currentStock.body.data.items[0]?.warehouseName, warehouse.name);
      },
    );
    await context.test(
      'payOS QR reserves stock and reconciles a signed repeated payment once',
      async (scenario) => {
        const businessId = authA.user.businessId;
        const warehouse = await prisma.warehouse.findFirstOrThrow({
          where: { businessId, branches: { code: 'MAIN' } },
        });

        assert.ok(warehouse.branchId);
        const product = await prisma.product.create({
          data: {
            businessId,
            code: 'POS-QR-TEST',
            name: 'Sản phẩm QR',
            unit: 'món',
            sellingPrice: 567875,
            taxRate: 9,
          },
        });
        const stock = await prisma.inventory.create({
          data: { businessId, warehouseId: warehouse.id, productId: product.id, quantity: 2 },
        });
        const checksumKey = 'fake-checksum-for-tests';
        const merchants = [{ businessId }];
        const service = new PosPayosService(
          new ConfigService({
            FRONTEND_URL: 'https://example.test',
            PAYOS_CLIENT_ID: 'fake-client',
            PAYOS_API_KEY: 'fake-api',
            PAYOS_CHECKSUM_KEY: checksumKey,
          }),
          new Proxy(prisma, {
            get(target, key) {
              if (key === 'posPayosMerchant') {
                return { findMany: async () => merchants };
              }

              return Reflect.get(target, key, target);
            },
          }),
          app.get(RetailTransactions),
          app.get(OrderWorkflow),
          app.get(RetailCore),
          app.get(PosService),
          app.get(PosPayosGateway),
        );
        const principal = {
          businessId,
          userId: authA.user.id,
          sessionId: randomUUID(),
          branchId: null,
          permissions: authA.user.permissions,
        };
        const links = new Map<number, { amount: number; status: PaymentLinkStatus }>();
        const create = scenario.mock.method(
          PaymentRequests.prototype,
          'create',
          async ({ orderCode, amount }: CreatePaymentLinkRequest) => {
            links.set(orderCode, { amount, status: 'PENDING' });

            return { orderCode, amount, paymentLinkId: String(orderCode), qrCode: 'mock-vietqr' };
          },
        );

        scenario.mock.method(PaymentRequests.prototype, 'get', async (key: string | number) => {
          const orderCode = Number(key);
          const link = links.get(orderCode)!;

          return {
            id: String(key),
            orderCode,
            ...link,
            amountPaid: link.status === 'PAID' ? link.amount : 0,
          };
        });
        scenario.mock.method(PaymentRequests.prototype, 'cancel', async (key: string | number) => {
          const orderCode = Number(key);
          const link = links.get(orderCode)!;

          link.status = 'CANCELLED';

          return { id: String(key), orderCode, ...link, amountPaid: 0 };
        });
        const requestId = randomUUID();
        const input = {
          requestId,
          branchId: warehouse.branchId,
          warehouseId: warehouse.id,
          items: [{ productId: product.id, quantity: '1' }],
          expectedTotal: '618984',
        };
        const readStock = () => prisma.inventory.findUniqueOrThrow({ where: { id: stock.id } });

        assert.equal(await service.enabled(authB.user.businessId), false);
        merchants.push({ businessId: authB.user.businessId });
        assert.equal(await service.enabled(authB.user.businessId), true);
        const open = await service.start(principal, input);

        assert.equal(open.qrCode, 'mock-vietqr');
        assert.equal(open.amount, '618984');
        assert.equal([...links.values()][0]?.amount, 618984);
        await assert.rejects(
          service.refresh(
            { ...principal, businessId: authB.user.businessId, userId: authB.user.id },
            requestId,
          ),
          /Không tìm thấy giao dịch QR/,
        );
        assert.equal((await service.start(principal, input)).requestId, requestId);
        assert.equal(create.mock.callCount(), 1);
        await assert.rejects(
          service.start(principal, { ...input, note: 'Changed cart' }),
          /đã được dùng/,
        );
        assert.equal((await readStock()).quantity.toString(), '2');
        assert.equal((await readStock()).reservedQuantity.toString(), '1');
        const incompatibleCash = await request(`/pos/orders/${requestId}/pay`, {
          method: 'POST',
          token: authA.accessToken,
          body: { method: 'CASH', idempotencyKey: 'blocked-pay-while-qr' },
        });

        assert.equal(incompatibleCash.body.code, 'PAYOS_PENDING');
        const apiUrl = await app.getUrl();
        const origin = new URL(app.get(ConfigService).getOrThrow<string>('FRONTEND_URL')).origin;
        const connect = (token: string, id: string) => {
          const socket = io(apiUrl, {
            path: '/api/v1/pos/payos/socket',
            addTrailingSlash: false,
            transports: ['websocket'],
            auth: { token, requestId: id },
            extraHeaders: { Origin: origin },
            autoConnect: false,
            reconnection: false,
          });

          scenario.after(() => {
            socket.disconnect();
          });

          return socket;
        };
        const owner = connect(authA.accessToken, requestId);
        const foreign = connect(authB.accessToken, requestId);
        const watching = waitForSocketEvent<string>(owner, 'payos:watching');
        const rejected = waitForSocketEvent<Error>(foreign, 'connect_error');

        owner.connect();
        foreign.connect();
        const [joined, socketError] = await Promise.all([watching, rejected]);

        assert.equal(joined, requestId);
        assert.equal(socketError.message, 'PAYOS_SOCKET_FORBIDDEN');

        const cancelId = randomUUID();

        await service.start(principal, { ...input, requestId: cancelId });
        const other = connect(authA.accessToken, cancelId);
        const otherWatching = waitForSocketEvent<string>(other, 'payos:watching');
        const otherEvents: string[] = [];

        other.on('payos:changed', (id: string) => otherEvents.push(id));
        other.connect();
        assert.equal(await otherWatching, cancelId);

        const orderCode = [...links.keys()][0]!;
        const event = {
          orderCode,
          amount: 618984,
          paymentLinkId: String(orderCode),
          code: '00',
          currency: 'VND',
        };
        const signed = Object.entries(event)
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([key, value]) => `${key}=${value}`)
          .join('&');
        const signature = createHmac('sha256', checksumKey).update(signed).digest('hex');

        links.get(orderCode)!.status = 'PAID';
        await assert.rejects(
          service.webhook({ data: event, signature: 'invalid' }),
          /Chữ ký webhook/,
        );
        const confirmed = waitForSocketEvent<string>(owner, 'payos:changed');
        const [changedId] = await Promise.all([
          confirmed,
          service.webhook({ data: event, signature }),
          service.webhook({ data: event, signature }),
          service.refresh(principal, requestId),
        ]);
        const paid = await service.refresh(principal, requestId);

        assert.equal(changedId, requestId);
        assert.equal(paid.status, 'PAID');
        assert.equal(paid.receipt?.paymentMethod, 'BANK_TRANSFER');
        assert.equal(paid.amount, '618984');
        assert.equal(await prisma.payment.count({ where: { orderId: requestId } }), 1);
        const invoice = await prisma.invoice.findFirstOrThrow({ where: { orderId: requestId } });

        assert.equal(invoice.status, 'ISSUED');
        assert.equal(invoice.totalAmount.toString(), '618984');
        assert.equal(invoice.roundingAdjustment.toString(), '0.25');
        assert.equal((await readStock()).quantity.toString(), '1');
        assert.equal((await readStock()).reservedQuantity.toString(), '1');

        const cancelled = waitForSocketEvent<string>(other, 'payos:changed');

        assert.equal((await service.refresh(principal, cancelId, true)).status, 'CANCELLED');
        assert.equal(await cancelled, cancelId);
        assert.deepEqual(otherEvents, [cancelId]);
        assert.equal((await readStock()).quantity.toString(), '1');
        assert.equal((await readStock()).reservedQuantity.toString(), '0');
      },
    );
    await context.test(
      'purchase receipt updates catalog stock and weighted average cost',
      async () => {
        type Purchase = { id: string; items: { id: string }[] };
        type ProductStock = { id: string; stock: string; averageCost: string | null };

        const { businessId } = authA.user;
        const token = authA.accessToken;
        const settings = await prisma.businessSetting.findUniqueOrThrow({ where: { businessId } });

        assert.ok(settings.defaultWarehouseId);
        const product = await prisma.product.create({
          data: {
            businessId,
            code: 'RECEIPT-STOCK',
            name: 'Receipt stock product',
            unit: 'item',
            purchasePrice: '9000',
            sellingPrice: '25000',
          },
        });
        const supplier = await prisma.supplier.create({
          data: { businessId, code: 'RECEIPT-SUPPLIER', name: 'Receipt test supplier' },
        });
        const post = <T>(path: string, body: unknown) =>
          request<T>(path, { method: 'POST', token, body });
        const assistant = (question: string) =>
          post<{ status: string; text: string; sources: { href: string }[] }>(
            '/management-assistant/questions',
            { question },
          );
        const catalogAnswer = await assistant('Có bao nhiêu SKU đang hoạt động?');

        assert.equal(catalogAnswer.status, 200, JSON.stringify(catalogAnswer.body));
        assert.equal(catalogAnswer.body.data.status, 'answered');
        assert.equal(catalogAnswer.body.data.sources[0]?.href, '/products');
        const missingBranch = await assistant(
          'Có bao nhiêu phiếu đã nhận hàng tại Chi nhánh Không Tồn Tại?',
        );

        assert.equal(missingBranch.body.data.status, 'insufficient');
        assert.match(missingBranch.body.data.text, /^Chưa đủ dữ liệu/);
        const wholeChainSales = await assistant('Doanh thu toàn chuỗi tuần này là bao nhiêu?');

        assert.equal(wholeChainSales.status, 200, JSON.stringify(wholeChainSales.body));
        const checkCatalog = async (stock: string, averageCost: string | null) => {
          const list = await request<ProductStock[]>('/products?code=RECEIPT-STOCK', { token });

          assert.equal(list.status, 200, JSON.stringify(list.body));
          assert.deepEqual(
            list.body.data.map(({ id, stock, averageCost }) => ({ id, stock, averageCost })),
            [{ id: product.id, stock, averageCost }],
          );
        };
        const receive = async (
          unitPrice: string,
          quantity: string,
          before: () => Promise<void>,
        ) => {
          const created = await post<Purchase>('/purchases', {
            warehouseId: settings.defaultWarehouseId,
            supplierId: supplier.id,
            items: [{ productId: product.id, quantity: '4', unitPrice }],
          });

          assert.equal(created.status, 201, JSON.stringify(created.body));
          const path = `/purchases/${created.body.data.id}`;
          const sent = await post<Purchase>(`${path}/confirm`, {});

          assert.equal(sent.status, 200, JSON.stringify(sent.body));

          await before();
          const body = { items: [{ itemId: sent.body.data.items[0]!.id, quantity }] };
          const received = await post<Purchase>(`${path}/complete`, body);

          assert.equal(received.status, 200, JSON.stringify(received.body));
          const repeated = await post<Purchase>(`${path}/complete`, body);

          assert.equal(repeated.status, 200, JSON.stringify(repeated.body));
        };

        await receive('10000', '2', () => checkCatalog('0', null));
        await checkCatalog('2', '10000');
        await receive('20000', '4', () => checkCatalog('2', '10000'));
        await checkCatalog('6', '16666.6667');
        const supplierDebt = await assistant('Công nợ nhà cung cấp RECEIPT-SUPPLIER là bao nhiêu?');
        const unknownSupplier = await assistant('Công nợ nhà cung cấp KHONG-TON-TAI là bao nhiêu?');
        const transferCount = await assistant('Có mấy phiếu chuyển kho tháng trước?');
        const unsupportedPeriod = await assistant('Có bao nhiêu vận đơn tháng 5?');

        assert.equal(supplierDebt.body.data.status, 'answered');
        assert.match(supplierDebt.body.data.text, /100\.000 đ/);
        assert.equal(unknownSupplier.body.data.status, 'insufficient');
        assert.equal(transferCount.body.data.status, 'answered');
        assert.equal(transferCount.body.data.sources[0]?.href, '/exchange/exports');
        assert.equal(unsupportedPeriod.body.data.status, 'insufficient');
        const stockOverview = await assistant('check tồn kho giúp tôi');

        assert.equal(stockOverview.status, 200, JSON.stringify(stockOverview.body));
        assert.match(stockOverview.body.data.text, /SKU có tồn khả dụng/);
        const missingSku = await assistant('check tồn kho mã KHONG-TON-TAI');

        assert.equal(missingSku.body.data.status, 'insufficient');
        assert.match(missingSku.body.data.text, /mã SKU hoặc mã vạch/);
        const stock = await prisma.inventory.findFirstOrThrow({
          where: { businessId, productId: product.id, warehouseId: settings.defaultWarehouseId },
        });

        assert.equal(stock.averageCost.toString(), '16666.6667');
      },
    );

    await context.test(
      'catalog filters stock by location and counts only complete combos per warehouse',
      async () => {
        const { businessId } = authA.user;
        const token = authA.accessToken;
        const branch = await prisma.branch.create({
          data: { businessId, code: 'CAT-A', name: 'Catalog A' },
        });
        const otherBranch = await prisma.branch.create({
          data: { businessId, code: 'CAT-B', name: 'Catalog B' },
        });
        const warehouse = await prisma.warehouse.findUniqueOrThrow({ where: { id: branch.id } });
        const incomplete = await prisma.warehouse.create({
          data: { businessId, code: 'CAT-A2', name: 'Independent A2' },
        });
        const other = await prisma.warehouse.findUniqueOrThrow({ where: { id: otherBranch.id } });
        const products = await Promise.all(
          ['CAT-ONE', 'CAT-TWO'].map((code) =>
            prisma.product.create({ data: { businessId, code, name: code, unit: 'item' } }),
          ),
        );
        const [a, b] = products;
        const combo = await prisma.combo.create({
          data: { businessId, code: 'CAT-COMBO', name: 'Catalog combo', sellingPrice: '25000' },
        });

        await prisma.comboItem.createMany({
          data: products.map(({ id }) => ({
            businessId,
            comboId: combo.id,
            productId: id,
            quantity: '1',
          })),
        });
        await prisma.inventory.createMany({
          data: [
            {
              warehouseId: warehouse.id,
              productId: a!.id,
              quantity: '3',
              reservedQuantity: '1',
              averageCost: '10000',
            },
            { warehouseId: warehouse.id, productId: b!.id, quantity: '10' },
            { warehouseId: incomplete.id, productId: a!.id, quantity: '10', averageCost: '23000' },
            { warehouseId: other.id, productId: a!.id, quantity: '20', averageCost: '30000' },
            { warehouseId: other.id, productId: b!.id, quantity: '11' },
          ].map((item) => ({ businessId, ...item })),
        });
        const list = async (
          resource: 'products' | 'combos',
          filters: string,
          expected: string[],
        ) => {
          const response = await request<{ stock: string; averageCost?: string }[]>(
            `/${resource}?${filters}`,
            { token },
          );

          assert.equal(response.status, 200, JSON.stringify(response.body));
          assert.deepEqual(
            response.body.data.map(({ stock }) => stock),
            expected,
          );

          return response.body.data;
        };

        const branchProducts = await list('products', `code=CAT-ONE&branchId=${branch.id}`, ['3']);

        assert.equal(branchProducts[0]?.averageCost, '10000');
        await list('products', `code=CAT-ONE&warehouseId=${warehouse.id}&stockFilter=LOW`, ['3']);
        await list('products', `code=CAT-ONE&branchId=${branch.id}&stockFilter=LOW`, ['3']);
        await list('products', `code=CAT-TWO&warehouseId=${incomplete.id}&stockFilter=OUT`, ['0']);
        await list('combos', 'code=CAT-COMBO', ['13']);
        await list('combos', `code=CAT-COMBO&branchId=${branch.id}&stockFilter=LOW`, ['2']);
        await list('combos', `code=CAT-COMBO&branchId=${branch.id}&stockFilter=OUT`, []);
        await list('combos', `code=CAT-COMBO&warehouseId=${incomplete.id}&stockFilter=OUT`, ['0']);

        const availability = (warehouseId: string) =>
          request<{ available: number }>(
            `/combos/${combo.id}/availability?warehouseId=${warehouseId}`,
            { token },
          );

        assert.equal((await availability(warehouse.id)).body.data.available, 2);
        assert.equal((await availability(incomplete.id)).body.data.available, 0);
        assert.equal(await prisma.inventory.count({ where: { warehouseId: incomplete.id } }), 1);
        assert.equal(
          (await request(`/combos?branchId=${branch.id}`, { token: authB.accessToken })).status,
          404,
        );
        await prisma.product.update({ where: { id: b!.id }, data: { status: 'INACTIVE' } });
        assert.equal((await availability(warehouse.id)).body.data.available, 0);
        await prisma.product.update({ where: { id: b!.id }, data: { status: 'ACTIVE' } });

        const central = await prisma.warehouse.create({
          data: { businessId, code: 'CAT-CENTRAL', name: 'Catalog central' },
        });

        await prisma.inventory.createMany({
          data: [
            { businessId, warehouseId: central.id, productId: a!.id, quantity: '5' },
            { businessId, warehouseId: central.id, productId: b!.id, quantity: '4' },
          ],
        });
        type Breakdown = {
          totalQuantity: string;
          totalAvailable: string;
          locations: {
            id: string;
            branchId: string | null;
            quantity: string;
            availableQuantity: string;
            warehouses: { id: string; quantity: string }[];
          }[];
        };
        const productPath = `/products/${a!.id}/stock-locations`;
        const productStock = await request<Breakdown>(productPath, { token });

        assert.equal(productStock.status, 200, JSON.stringify(productStock.body));
        assert.equal(productStock.body.data.totalQuantity, '38');
        assert.equal(productStock.body.data.totalAvailable, '37');
        const productBranch = productStock.body.data.locations.find(
          (location) => location.branchId === branch.id,
        );

        assert.equal(productBranch?.quantity, '3');
        assert.equal(productBranch?.availableQuantity, '2');
        assert.equal(
          productStock.body.data.locations.find((location) => location.id === central.id)?.quantity,
          '5',
        );
        assert.equal((await request(productPath, { token: authB.accessToken })).status, 404);

        const comboStock = await request<Breakdown>(`/combos/${combo.id}/stock-locations`, {
          token,
        });

        assert.equal(comboStock.status, 200, JSON.stringify(comboStock.body));
        assert.equal(comboStock.body.data.totalQuantity, '17');
        const comboBranch = comboStock.body.data.locations.find(
          (location) => location.branchId === branch.id,
        );

        assert.equal(comboBranch?.quantity, '2');
        assert.equal(
          comboStock.body.data.locations.find(({ id }) => id === incomplete.id)?.quantity,
          '0',
        );
        assert.equal(
          comboStock.body.data.locations.find((location) => location.id === central.id)?.quantity,
          '4',
        );

        const search = await request<
          {
            availableQuantity: string;
            branchQuantity: string;
            centralQuantity: string;
            totalQuantity: string;
          }[]
        >(
          `/pos/products/search?productId=${a!.id}&warehouseId=${branch.id}&branchId=${branch.id}`,
          { token },
        );

        assert.equal(search.status, 200, JSON.stringify(search.body));
        assert.equal(search.body.data[0]?.availableQuantity, '2');
        assert.equal(search.body.data[0]?.branchQuantity, '3');
        assert.equal(search.body.data[0]?.centralQuantity, '15');
        assert.equal(search.body.data[0]?.totalQuantity, '38');
        const warehouseList = await request<{ id: string; branchId: string | null }[]>(
          '/warehouses?limit=100',
          { token },
        );

        assert.ok(!warehouseList.body.data.some(({ id }) => id === branch.id));
        assert.equal(warehouseList.body.data.find(({ id }) => id === central.id)?.branchId, null);

        const post = (path: string, body: unknown = {}) =>
          request<{ id: string; status: string }>(path, { method: 'POST', token, body });
        const at = async (warehouseId: string) =>
          (
            await prisma.inventory.findFirst({
              where: { businessId, warehouseId, productId: a!.id },
            })
          )?.quantity.toString() ?? '0';
        const sourceItems = await request<{ id: string; availableQuantity: string }[]>(
          '/stock-transfers/source-stock?warehouseId=' + central.id + '&keyword=CAT-ONE',
          { token },
        );

        assert.equal(sourceItems.status, 200, JSON.stringify(sourceItems.body));
        assert.deepEqual(
          sourceItems.body.data.map(({ id, availableQuantity }) => [id, availableQuantity]),
          [[a!.id, '5']],
        );

        const createTransfer = (
          sourceWarehouseId: string,
          targetWarehouseId: string,
          quantity: string,
        ) =>
          post('/stock-transfers', {
            sourceWarehouseId,
            targetWarehouseId,
            items: [{ productId: a!.id, quantity, unitPrice: '12000', note: 'Ghi chú dòng' }],
          });
        const prepare = async (path: string) => {
          const opened = await post(path + '/open');

          assert.equal(opened.body.data.status, 'PREPARING', JSON.stringify(opened.body));
          const saved = await request<{ status: string }>(path, {
            method: 'PATCH',
            token,
            body: { finalize: true },
          });

          assert.equal(saved.body.data.status, 'CONFIRMED', JSON.stringify(saved.body));
        };

        assert.equal((await createTransfer(central.id, branch.id, '0.5')).status, 400);
        const draft = await createTransfer(central.id, branch.id, '2');

        assert.equal(draft.status, 201, JSON.stringify(draft.body));
        assert.equal(await at(central.id), '5');
        assert.equal(await at(branch.id), '3');

        const path = '/stock-transfers/' + draft.body.data.id;
        const filtered = await request<
          { source: { type: string }; target: { type: string }; totalQuantity: string }[]
        >(
          '/stock-transfers?keyword=Catalog%20central&sourceWarehouseId=' +
            central.id +
            '&targetWarehouseId=' +
            branch.id,
          { token },
        );

        assert.equal(filtered.status, 200, JSON.stringify(filtered.body));
        assert.deepEqual(
          filtered.body.data.map(({ source, target, totalQuantity }) => [
            source.type,
            target.type,
            totalQuantity,
          ]),
          [['warehouse', 'branch', '2']],
        );
        const detail = await request<{ items: { note: string }[] }>(path, { token });

        assert.equal(detail.body.data.items[0]?.note, 'Ghi chú dòng');

        assert.equal((await post(path + '/send')).status, 409);
        await prepare(path);
        assert.equal((await post(path + '/send')).body.data.status, 'IN_TRANSIT');
        assert.equal(await at(central.id), '3');
        assert.equal(await at(branch.id), '3');
        assert.equal((await post(path + '/receive')).body.data.status, 'RECEIVED');
        assert.equal((await post(path + '/receive')).body.data.status, 'RECEIVED');
        assert.equal(await at(branch.id), '5');

        for (const [source, target, expected] of [
          [branch.id, otherBranch.id, '21'],
          [otherBranch.id, incomplete.id, '11'],
        ]) {
          const transfer = await createTransfer(source!, target!, '1');

          assert.equal(transfer.status, 201, JSON.stringify(transfer.body));
          const transferPath = '/stock-transfers/' + transfer.body.data.id;

          await prepare(transferPath);
          assert.equal((await post(transferPath + '/send')).body.data.status, 'IN_TRANSIT');
          assert.equal((await post(transferPath + '/receive')).body.data.status, 'RECEIVED');
          assert.equal(await at(target!), expected);
        }

        const shipping = await createTransfer(central.id, branch.id, '1');
        const shippingPath = '/stock-transfers/' + shipping.body.data.id;

        await prepare(shippingPath);
        assert.equal((await post(shippingPath + '/send')).body.data.status, 'IN_TRANSIT');
        assert.equal(await at(central.id), '2');
        assert.equal(await at(branch.id), '4');

        const returned = await request<{
          id: string;
          status: string;
          kind: string;
          sourceWarehouseId: string;
          targetWarehouseId: string;
          returnOfId: string;
          note: string;
        }>(shippingPath + '/return', { method: 'POST', token, body: { note: 'Trả hàng lỗi' } });

        assert.equal(returned.status, 200, JSON.stringify(returned.body));
        assert.equal(returned.body.data.status, 'IN_TRANSIT');
        assert.equal(returned.body.data.kind, 'RETURN');
        assert.equal(returned.body.data.returnOfId, shipping.body.data.id);
        assert.equal(returned.body.data.sourceWarehouseId, branch.id);
        assert.equal(returned.body.data.targetWarehouseId, central.id);
        assert.equal(returned.body.data.note, 'Trả hàng lỗi');
        assert.equal(await at(branch.id), '4');
        assert.equal(await at(central.id), '2');
        assert.equal(
          (await request<{ status: string }>(shippingPath, { token })).body.data.status,
          'RECEIVED',
        );
        assert.equal(
          (await post(shippingPath + '/return', { note: 'Trả hàng lỗi' })).body.data.id,
          returned.body.data.id,
        );
        assert.equal(
          (await post('/stock-transfers/' + returned.body.data.id + '/receive')).body.data.status,
          'RECEIVED',
        );
        assert.equal(await at(central.id), '3');

        const cancelDraft = await createTransfer(central.id, branch.id, '1');

        assert.equal(
          (await post('/stock-transfers/' + cancelDraft.body.data.id + '/cancel')).body.data.status,
          'CANCELLED',
        );
        assert.equal(await at(central.id), '3');
        const returnedList = await request<{ id: string }[]>(
          '/stock-transfers?kind=RETURN&sort=totalQuantity',
          { token },
        );

        assert.equal(returnedList.status, 200, JSON.stringify(returnedList.body));
        assert.deepEqual(
          returnedList.body.data.map(({ id }) => id),
          [returned.body.data.id],
        );
      },
    );

    await context.test(
      'creates delivery drafts and follows the shipper assignment through delivery',
      async () => {
        const { businessId } = authA.user;
        const warehouse = await prisma.warehouse.findFirstOrThrow({
          where: { businessId, branches: { code: 'MAIN' } },
        });

        assert.ok(warehouse.branchId);
        const product = await prisma.product.create({
          data: {
            businessId,
            code: 'ORDER-SHIPPING',
            name: 'Delivery sample',
            unit: 'item',
            sellingPrice: '100000',
          },
        });
        const create = (
          items: { productId: string; quantity: string }[],
          assignedTo?: string,
          options: { warehouseId?: string; responsibleId?: string; sellerId?: string | null } = {},
        ) =>
          request<{
            id: string;
            status: string;
            subtotal: string;
            shippingFee: string;
            totalAmount: string;
          }>('/orders', {
            method: 'POST',
            token: authA.accessToken,
            body: {
              branchId: warehouse.branchId,
              warehouseId: warehouse.id,
              ...options,
              shippingFee: '20000',
              deliveryDetails: {
                recipientName: 'Test recipient',
                recipientPhone: '0900000000',
                deliveryAddress: 'Test address',
                assignedTo,
              },
              items,
            },
          });

        for (const [items, subtotal, total] of [
          [[], '0', '20000'],
          [[{ productId: product.id, quantity: '1' }], '100000', '120000'],
        ] as const) {
          const created = await create([...items]);

          assert.equal(created.status, 201, JSON.stringify(created.body));
          assert.equal(created.body.data.status, 'DRAFT');
          assert.equal(created.body.data.subtotal, subtotal);
          assert.equal(created.body.data.shippingFee, '20000');
          assert.equal(created.body.data.totalAmount, total);
        }

        const [owner, permissions] = await Promise.all([
          prisma.user.findUniqueOrThrow({
            where: { id: authA.user.id },
            select: { passwordHash: true },
          }),
          prisma.permission.findMany({
            where: { code: { in: ['deliveries.my', 'deliveries.start', 'deliveries.complete'] } },
          }),
        ]);
        const role = await prisma.role.create({
          data: { businessId, code: 'DELIVERY_TEST', name: 'Shipper test' },
        });
        const otherRole = await prisma.role.create({
          data: { businessId, code: 'NON_DELIVERY_TEST', name: 'Staff test' },
        });

        assert.equal(permissions.length, 3);
        await prisma.rolePermission.createMany({
          data: permissions.map(({ id }) => ({ businessId, roleId: role.id, permissionId: id })),
        });
        const otherBranch = await prisma.branch.create({
          data: { businessId, code: 'DELIVERY_TEST_OTHER', name: 'Other delivery branch' },
        });
        const staff = (
          name: string,
          roleId: string,
          branchId: string,
          status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE',
        ) =>
          prisma.user.create({
            data: {
              businessId,
              roleId,
              branchId,
              status,
              fullName: name,
              username: `${name}_${suffix}`.toLowerCase(),
              passwordHash: owner.passwordHash,
            },
          });
        const [shipper, replacement, inactive, nonShipper, wrongBranch] = await Promise.all([
          staff('TestShipper', role.id, warehouse.branchId),
          staff('ReplacementShipper', role.id, warehouse.branchId),
          staff('InactiveShipper', role.id, warehouse.branchId, 'INACTIVE'),
          staff('OtherStaff', otherRole.id, warehouse.branchId),
          staff('WrongBranch', role.id, otherBranch.id),
        ]);
        const source = await prisma.warehouse.findUniqueOrThrow({ where: { id: otherBranch.id } });
        const sellingStock = await prisma.inventory.update({
          where: {
            businessId_warehouseId_productId: {
              businessId,
              warehouseId: warehouse.id,
              productId: product.id,
            },
          },
          data: { quantity: 7 },
        });
        const stock = await prisma.inventory.create({
          data: { businessId, warehouseId: source.id, productId: product.id, quantity: 3 },
        });
        const draft = await create([{ productId: product.id, quantity: '1' }], undefined, {
          warehouseId: source.id,
          responsibleId: nonShipper.id,
          sellerId: null,
        });

        assert.equal(draft.status, 201, JSON.stringify(draft.body));
        const delivery = await prisma.delivery.findFirstOrThrow({
          where: { businessId, orderId: draft.body.data.id },
        });

        assert.equal(delivery.assignedTo, null);
        const path = `/deliveries/${delivery.id}`;
        const auth = { token: authA.accessToken };
        const staffList = await request<{ id: string; fullName: string }[]>(
          `/orders/staff/${warehouse.branchId}`,
          auth,
        );

        assert.equal(staffList.status, 200, JSON.stringify(staffList.body));
        assert.ok(staffList.body.data.some(({ id }) => id === nonShipper.id));
        assert.ok(
          staffList.body.data.every(({ id }) => id !== inactive.id && id !== wrongBranch.id),
        );
        const orderDetails = await request<{
          warehouseName: string;
          responsibleName: string;
          sellerName: string | null;
          items: { warehouseName: string }[];
        }>(`/orders/${draft.body.data.id}`, auth);

        assert.equal(orderDetails.status, 200, JSON.stringify(orderDetails.body));
        assert.equal(orderDetails.body.data.warehouseName, source.name);
        assert.equal(orderDetails.body.data.items[0]?.warehouseName, source.name);
        assert.equal(orderDetails.body.data.responsibleName, nonShipper.fullName);
        assert.equal(orderDetails.body.data.sellerName, null);
        const owned = await request<{ id: string }[]>(
          `/orders?responsibleId=${nonShipper.id}`,
          auth,
        );

        assert.equal(owned.status, 200, JSON.stringify(owned.body));
        assert.ok(owned.body.data.some(({ id }) => id === draft.body.data.id));
        assert.equal(
          (await create([], undefined, { sellerId: wrongBranch.id })).body.code,
          'ORDER_STAFF_UNAVAILABLE',
        );
        const eligible = await request<{ id: string; fullName: string }[]>(
          `${path}/shippers`,
          auth,
        );

        assert.equal(eligible.status, 200, JSON.stringify(eligible.body));
        assert.ok(
          eligible.body.data.some(
            (item) => item.id === shipper.id && item.fullName === shipper.fullName,
          ),
        );
        assert.ok(eligible.body.data.every((item) => Object.keys(item).length === 2));
        const branchShippers = await request(`/deliveries/shippers/${warehouse.branchId}`, auth);

        assert.deepEqual(branchShippers.body.data, eligible.body.data);
        assert.equal((await request(`${path}/shippers`, { token: authB.accessToken })).status, 404);

        const assign = (assignedTo: string) =>
          request<{ assignedTo: string; assignedAt: string; status: string }>(`${path}/assign`, {
            ...auth,
            method: 'POST',
            body: { assignedTo },
          });

        for (const employee of [inactive, nonShipper, wrongBranch, authB.user]) {
          assert.ok(eligible.body.data.every((item) => item.id !== employee.id));
          const rejected = await assign(employee.id);

          assert.equal(rejected.status, 409, JSON.stringify(rejected.body));
          assert.equal(rejected.body.code, 'SHIPPER_NOT_ELIGIBLE');
        }

        const assigned = await assign(shipper.id);

        assert.equal(assigned.status, 200, JSON.stringify(assigned.body));
        assert.equal(assigned.body.data.assignedTo, shipper.id);
        assert.equal(assigned.body.data.status, 'ASSIGNED');
        assert.ok(assigned.body.data.assignedAt);
        const saved = await prisma.delivery.findUniqueOrThrow({ where: { id: delivery.id } });

        assert.equal(saved.assignedTo, shipper.id);
        assert.equal(saved.status, 'ASSIGNED');
        assert.ok(saved.assignedAt);
        const deliveries = await request<{ id: string; shipperName: string | null }[]>(
          `/deliveries?branchId=${warehouse.branchId}&limit=100`,
          auth,
        );

        assert.equal(deliveries.status, 200, JSON.stringify(deliveries.body));
        assert.equal(
          deliveries.body.data.find((item) => item.id === delivery.id)?.shipperName,
          shipper.fullName,
        );

        const firstSignIn = await login(shipper.username, firstPassword);
        const replacementSignIn = await login(replacement.username, firstPassword);

        assert.equal(firstSignIn.status, 200, JSON.stringify(firstSignIn.body));
        assert.equal(replacementSignIn.status, 200, JSON.stringify(replacementSignIn.body));
        const firstShipperToken = firstSignIn.body.data.accessToken;
        const replacementToken = replacementSignIn.body.data.accessToken;
        const myDelivery = async (token: string) => {
          const response = await request<{ id: string; status: string; amountDue: string }[]>(
            '/deliveries/my',
            {
              token,
            },
          );

          assert.equal(response.status, 200, JSON.stringify(response.body));

          return response.body.data.find((item) => item.id === delivery.id);
        };

        assert.equal((await myDelivery(firstShipperToken))?.status, 'ASSIGNED');
        assert.equal(await myDelivery(replacementToken), undefined);
        const reassigned = await assign(replacement.id);

        assert.equal(reassigned.status, 200, JSON.stringify(reassigned.body));
        assert.equal(reassigned.body.data.assignedTo, replacement.id);
        assert.equal(await myDelivery(firstShipperToken), undefined);
        assert.equal((await myDelivery(replacementToken))?.status, 'ASSIGNED');

        const post = (url: string, token: string, body: object = {}) =>
          request<{ status: string }>(url, { method: 'POST', token, body });
        const orderPath = `/orders/${draft.body.data.id}`;

        for (const [step, status] of [
          ['confirm', 'CONFIRMED'],
          ['start-packing', 'PACKING'],
          ['ready-to-deliver', 'READY_TO_DELIVER'],
        ] as const) {
          const result = await post(`${orderPath}/${step}`, authA.accessToken);

          assert.equal(result.status, 200, JSON.stringify(result.body));
          assert.equal(result.body.data.status, status);
        }

        const previousShipper = await post(`${path}/start`, firstShipperToken);

        assert.equal(previousShipper.status, 403);
        assert.equal(previousShipper.body.code, 'DELIVERY_ASSIGNEE_REQUIRED');
        const started = await post(`${path}/start`, replacementToken);

        assert.equal(started.status, 200, JSON.stringify(started.body));
        assert.equal((await myDelivery(replacementToken))?.status, 'DELIVERING');

        assert.equal((await myDelivery(replacementToken))?.amountDue, draft.body.data.totalAmount);
        const completed = await post(`${path}/complete`, replacementToken);

        assert.equal(completed.status, 200, JSON.stringify(completed.body));
        assert.equal((await myDelivery(replacementToken))?.status, 'DELIVERED');
        const unpaid = await post(`${orderPath}/complete`, authA.accessToken);

        assert.equal(unpaid.status, 409);
        assert.equal(unpaid.body.code, 'PAYMENT_INCOMPLETE');

        const payment = await post(`${orderPath}/payments`, authA.accessToken, {
          amount: draft.body.data.totalAmount,
          method: 'BANK_TRANSFER',
          idempotencyKey: randomUUID(),
        });

        assert.equal(payment.status, 201, JSON.stringify(payment.body));
        assert.equal((await myDelivery(replacementToken))?.amountDue, '0');
        const finalized = await post(`${orderPath}/complete`, authA.accessToken);

        assert.equal(finalized.status, 200, JSON.stringify(finalized.body));
        const completedOrder = await prisma.order.findUniqueOrThrow({
          where: { id: draft.body.data.id },
        });
        const updatedStock = await prisma.inventory.findUniqueOrThrow({ where: { id: stock.id } });

        assert.equal(completedOrder.status, 'COMPLETED');
        assert.equal(updatedStock.quantity.toString(), '2');
        assert.equal(updatedStock.reservedQuantity.toString(), '0');
        const untouchedStock = await prisma.inventory.findUniqueOrThrow({
          where: { id: sellingStock.id },
        });

        assert.equal(untouchedStock.quantity.toString(), '7');

        const initialAssignment = await create([], shipper.id, { sellerId: replacement.id });

        assert.equal(initialAssignment.status, 201, JSON.stringify(initialAssignment.body));
        const initialDelivery = await prisma.delivery.findFirstOrThrow({
          where: { orderId: initialAssignment.body.data.id },
        });

        assert.equal(initialDelivery.status, 'ASSIGNED');
        assert.equal(initialDelivery.assignedTo, shipper.id);
        const soldOrder = await prisma.order.findUniqueOrThrow({
          where: { id: initialAssignment.body.data.id },
        });

        assert.equal(soldOrder.sellerId, replacement.id);
        assert.equal((await create([], nonShipper.id)).body.code, 'SHIPPER_NOT_ELIGIBLE');
      },
    );

    await context.test(
      'current role permissions and account status take effect immediately',
      async () => {
        const permission = await prisma.permission.findUniqueOrThrow({
          where: { code: 'business.update' },
        });

        await prisma.rolePermission.deleteMany({
          where: {
            businessId: authB.user.businessId,
            roleId: authB.user.role.id,
            permissionId: permission.id,
          },
        });
        assert.equal(
          (
            await request('/business', {
              method: 'PATCH',
              token: authB.accessToken,
              body: { name: 'Denied' },
            })
          ).status,
          403,
        );
        assert.equal((await request('/business', { token: authB.accessToken })).status, 200);
        await prisma.role.update({
          where: { id: authB.user.role.id },
          data: { status: 'INACTIVE' },
        });
        assert.equal((await request('/auth/me', { token: authB.accessToken })).status, 401);
        await prisma.role.update({ where: { id: authB.user.role.id }, data: { status: 'ACTIVE' } });
        await prisma.business.update({
          where: { id: authB.user.businessId },
          data: { status: 'INACTIVE' },
        });
        assert.equal((await request('/auth/me', { token: authB.accessToken })).status, 401);
        await prisma.business.update({
          where: { id: authB.user.businessId },
          data: { status: 'ACTIVE' },
        });
        await prisma.user.update({ where: { id: authB.user.id }, data: { status: 'INACTIVE' } });
        assert.equal((await request('/auth/me', { token: authB.accessToken })).status, 401);
        await prisma.user.update({ where: { id: authB.user.id }, data: { status: 'ACTIVE' } });
      },
    );
    await context.test(
      'login resolves a unique account by username and returns a generic credential error',
      async () => {
        const wrong = await login('OWNER', 'Incorrect password!');
        const missing = await login(`MISSING_${suffix}`, firstPassword);

        assert.equal(wrong.status, 401);
        assert.equal(missing.status, 401);
        assert.equal(wrong.body.code, missing.body.code);
        const valid = await login('OWNER', firstPassword);

        assert.equal(valid.status, 200);
        assert.equal(valid.body.data.user.businessId, authA.user.businessId);
      },
    );
    await context.test('refresh rotates tokens; only one concurrent refresh succeeds', async () => {
      const old = authA;
      const rotated = await refresh(old.refreshToken);

      assert.equal(rotated.status, 200);
      authA = rotated.body.data;
      assert.equal((await request('/auth/me', { token: old.accessToken })).status, 401);
      assert.equal((await refresh(old.refreshToken)).status, 401);
      const results = await Promise.all([refresh(authA.refreshToken), refresh(authA.refreshToken)]);

      assert.deepEqual(results.map((result) => result.status).sort(), [200, 401]);
      authA = results.find((result) => result.status === 200)!.body.data;
      assert.equal((await request('/auth/me', { token: authA.accessToken })).status, 200);
    });
    await context.test('logout revokes access and refresh credentials', async () => {
      assert.equal(
        (await request('/auth/logout', { method: 'POST', token: authA.accessToken })).status,
        200,
      );
      assert.equal((await request('/auth/me', { token: authA.accessToken })).status, 401);
      assert.equal((await refresh(authA.refreshToken)).status, 401);
      authA = (await login('OWNER', firstPassword)).body.data;
    });
    await context.test(
      'changing password revokes every session and rejects the old password',
      async () => {
        const otherSession = (await login('OWNER', firstPassword)).body.data;

        assert.equal(
          (
            await request('/auth/change-password', {
              method: 'POST',
              token: authA.accessToken,
              body: { currentPassword: 'Incorrect password!', newPassword: changedPassword },
            })
          ).status,
          401,
        );
        assert.equal(
          (
            await request('/auth/change-password', {
              method: 'POST',
              token: authA.accessToken,
              body: { currentPassword: firstPassword, newPassword: changedPassword },
            })
          ).status,
          200,
        );
        assert.equal((await request('/auth/me', { token: authA.accessToken })).status, 401);
        assert.equal((await request('/auth/me', { token: otherSession.accessToken })).status, 401);
        assert.equal((await refresh(otherSession.refreshToken)).status, 401);
        assert.equal((await login('OWNER', firstPassword)).status, 401);
        const changed = await login('OWNER', changedPassword);

        assert.equal(changed.status, 200);
        authA = changed.body.data;
      },
    );
    await context.test('reset tokens are private, single-use and revoke all sessions', async () => {
      const forgot = (email: string) =>
        request('/auth/forgot-password', { method: 'POST', body: { businessCode: codeA, email } });
      const unknown = await forgot('unknown@example.test');
      const known = await forgot(`owner_${suffix}_owner@example.test`);

      assert.equal(known.status, 202);
      assert.deepEqual(known.body, unknown.body);
      assert.equal(delivered.length, 1);
      const oldToken = delivered[0]!.token;

      await forgot(`owner_${suffix}_owner@example.test`);
      const token = delivered[1]!.token;

      assert.equal(JSON.stringify(known.body).includes(token), false);
      assert.equal(
        (
          await request('/auth/reset-password', {
            method: 'POST',
            body: { token: oldToken, newPassword: resetPassword },
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await request('/auth/reset-password', {
            method: 'POST',
            body: { token, newPassword: resetPassword },
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await request('/auth/reset-password', {
            method: 'POST',
            body: { token, newPassword: resetPassword },
          })
        ).status,
        400,
      );
      assert.equal((await request('/auth/me', { token: authA.accessToken })).status, 401);
      assert.equal((await login('OWNER', changedPassword)).status, 401);
      const reset = await login('OWNER', resetPassword);

      assert.equal(reset.status, 200);
      authA = reset.body.data;
      await forgot(`owner_${suffix}_owner@example.test`);
      const expiredToken = delivered[2]!.token;

      await prisma.passwordResetToken.update({
        where: { tokenHash: tokenHash(expiredToken) },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      assert.equal(
        (
          await request('/auth/reset-password', {
            method: 'POST',
            body: { token: expiredToken, newPassword: firstPassword },
          })
        ).status,
        400,
      );
    });
    await context.test(
      'expired access can refresh; expired refresh credentials cannot',
      async () => {
        await prisma.authSession.update({
          where: { accessTokenHash: tokenHash(authA.accessToken) },
          data: { accessExpiresAt: new Date(Date.now() - 1000) },
        });
        assert.equal((await request('/auth/me', { token: authA.accessToken })).status, 401);
        const rotated = await refresh(authA.refreshToken);

        assert.equal(rotated.status, 200);
        authA = rotated.body.data;
        await prisma.authSession.update({
          where: { accessTokenHash: tokenHash(authA.accessToken) },
          data: {
            accessExpiresAt: new Date(Date.now() - 2000),
            refreshExpiresAt: new Date(Date.now() - 1000),
          },
        });
        assert.equal((await refresh(authA.refreshToken)).status, 401);
      },
    );
    await context.test('account profile persists and account deletion revokes access', async () => {
      const profile = {
        firstName: 'Thế',
        lastName: 'Duy',
        email: `profile_${suffix}@example.test`,
        gender: 'MALE',
        dob: '1995-06-15',
        address: 'Hà Nội',
      };
      const saved = await request<UserData>('/auth/me', {
        method: 'PATCH',
        token: authB.accessToken,
        body: profile,
      });

      assert.equal(saved.status, 200, JSON.stringify(saved.body));
      assert.equal(saved.body.data.fullName, 'Thế Duy');
      assert.equal(
        (await prisma.user.findUniqueOrThrow({ where: { id: authB.user.id } })).address,
        profile.address,
      );
      assert.equal((await request('/auth/me', { token: authB.accessToken })).status, 200);
      assert.equal(
        (
          await request('/auth/me', {
            method: 'DELETE',
            token: authB.accessToken,
            body: { password: 'wrong' },
          })
        ).status,
        401,
      );
      const deleted = await request('/auth/me', {
        method: 'DELETE',
        token: authB.accessToken,
        body: { password: firstPassword },
      });

      assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
      assert.equal((await request('/auth/me', { token: authB.accessToken })).status, 401);
      assert.equal((await refresh(authB.refreshToken)).status, 401);
      assert.equal((await login('SECOND_OWNER', firstPassword)).status, 401);
      assert.equal(
        (await prisma.user.findUniqueOrThrow({ where: { id: authB.user.id } })).status,
        'INACTIVE',
      );
    });
  } finally {
    try {
      const businesses = await prisma.business.findMany({
        where: {
          OR: [codeA, codeB].map((code) => ({
            code: { equals: code, mode: 'insensitive' as const },
          })),
        },
        select: { id: true },
      });
      const businessId = { in: businesses.map((business) => business.id) };

      await prisma.$transaction(async (transaction) => {
        await transaction.authSession.deleteMany({ where: { businessId } });
        await transaction.passwordResetToken.deleteMany({ where: { businessId } });
        await transaction.auditLog.deleteMany({ where: { businessId } });
        await transaction.inventoryTransaction.deleteMany({ where: { businessId } });
        await transaction.stockTransferItem.deleteMany({ where: { businessId } });
        await transaction.stockTransfer.deleteMany({ where: { businessId } });
        await transaction.supplierLedgerEntry.deleteMany({ where: { businessId } });
        await transaction.purchaseItem.deleteMany({ where: { businessId } });
        await transaction.purchase.deleteMany({ where: { businessId } });
        await transaction.supplier.deleteMany({ where: { businessId } });
        await transaction.stockReservation.deleteMany({ where: { businessId } });
        await transaction.invoice.deleteMany({ where: { businessId } });
        await transaction.payment.deleteMany({ where: { businessId } });
        await transaction.returnItem.deleteMany({ where: { businessId } });
        await transaction.saleReturn.deleteMany({ where: { businessId } });
        await transaction.orderItemComponent.deleteMany({ where: { businessId } });
        await transaction.orderItem.deleteMany({ where: { businessId } });
        await transaction.posPayosCheckout.deleteMany({ where: { businessId } });
        await transaction.delivery.deleteMany({ where: { businessId } });
        await transaction.order.deleteMany({ where: { businessId } });
        await transaction.quotation.deleteMany({ where: { businessId } });
        await transaction.crmCatalogEntry.deleteMany({ where: { businessId } });
        await transaction.customer.deleteMany({ where: { businessId } });
        await transaction.promotionBranch.deleteMany({ where: { businessId } });
        await transaction.promotion.deleteMany({ where: { businessId } });
        await transaction.inventory.deleteMany({ where: { businessId } });
        await transaction.comboItem.deleteMany({ where: { businessId } });
        await transaction.combo.deleteMany({ where: { businessId } });
        await transaction.product.deleteMany({ where: { businessId } });
        await transaction.brand.deleteMany({ where: { businessId } });
        await transaction.productCategory.deleteMany({ where: { businessId } });
        await transaction.user.deleteMany({ where: { businessId } });
        await transaction.rolePermission.deleteMany({ where: { businessId } });
        await transaction.role.deleteMany({ where: { businessId } });
        await transaction.businessSetting.deleteMany({ where: { businessId } });
        await transaction.warehouse.deleteMany({ where: { businessId } });
        await transaction.branch.deleteMany({ where: { businessId } });
        await transaction.subscription.deleteMany({ where: { businessId } });
        await transaction.business.deleteMany({ where: { id: businessId } });
      });
      assert.equal(await prisma.business.count({ where: { id: businessId } }), 0);
    } finally {
      await app.close();
    }
  }
});
