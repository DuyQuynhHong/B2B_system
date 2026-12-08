const assert = require('node:assert/strict');
const { readFileSync, writeFileSync } = require('node:fs');
const { setTimeout: delay } = require('node:timers/promises');
const path = require('node:path');

const fixtures = JSON.parse(readFileSync(path.join(__dirname, 'cases.json'), 'utf8'));
const approved = JSON.parse(
  readFileSync(path.join(__dirname, 'ikiot-openai-approved-samples.json'), 'utf8'),
);
const web = 'http://localhost:3000';
const api = 'http://127.0.0.1:3002/api/v1';
const prefix = '/management-assistant';
const dateRange = 'from=2026-11-01&to=2026-12-07';
const fmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

async function until(check, label, timeout = 45_000) {
  const deadline = Date.now() + timeout;

  while (Date.now() < deadline) {
    try {
      const value = await check();

      if (value) {
        return value;
      }
    } catch {}

    await delay(300);
  }

  throw Error(`Timed out: ${label}`);
}

async function get(token, route) {
  const response = await fetch(api + route, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  });
  const payload = await response.json();

  return { status: response.status, value: payload };
}

async function main() {
  const accounts = JSON.parse(process.env.IKIOT_QA_ACCOUNTS);
  const port = Number(process.argv[2]);

  assert.ok(port > 0);
  const target = await until(
    async () =>
      (await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json())).find(
        (t) => t.type === 'page',
      ),
    'Chrome page',
  );
  const socket = new WebSocket(target.webSocketDebuggerUrl);

  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });

  try {
    let sequence = 0;
    const pending = new Map();
    const events = [];

    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      const callback = pending.get(message.id);

      if (callback) {
        pending.delete(message.id);

        if (message.error) {
          callback.reject(Error(message.error.message));
        } else {
          callback.resolve(message.result);
        }
      }

      if (message.method === 'Network.responseReceived') {
        events.push(message.params);
      }
    });
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++sequence;

        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    const evaluate = async (expression) => {
      const reply = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });

      if (reply.exceptionDetails) {
        throw Error(reply.exceptionDetails.text);
      }

      return reply.result.value;
    };
    const dom = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
    const click = (selector) => evaluate(`${dom(selector)}.click()`);

    async function type(selector, value, replace = false) {
      await evaluate(`{const el=${dom(selector)}; el.focus(); ${replace ? 'el.select();' : ''}}`);
      await send('Input.insertText', { text: value });
    }

    async function response(pathname, start, timeout) {
      const event = await until(
        () =>
          events
            .slice(start)
            .find((e) => new URL(e.response.url).pathname.endsWith(`/api/v1${pathname}`)),
        pathname,
        timeout,
      );
      const raw = await until(
        () => send('Network.getResponseBody', { requestId: event.requestId }),
        pathname,
      );

      return { status: event.response.status, payload: JSON.parse(raw.body) };
    }

    const launcher = 'button[aria-label="Mở trợ lý quản lý"]';
    const form = 'input[aria-label="Câu hỏi cho trợ lý quản lý"]';

    await send('Page.enable');
    await send('Network.enable');

    async function login(account) {
      await send('Page.navigate', { url: 'about:blank' });
      await send('Storage.clearDataForOrigin', { origin: web, storageTypes: 'all' });
      await send('Page.navigate', { url: `${web}/` });
      await until(
        () =>
          evaluate(`(() => {const f=document.querySelector('form.auth-form');
        return !!f && Object.keys(f).some(k=>k.startsWith('__reactProps') && typeof f[k].onSubmit==='function');})()`),
        'login form',
        120_000,
      );
      await type('#username', account.username);
      await type('#password', account.password);
      const start = events.length;

      await click('button[type="submit"]');
      const result = await response('/auth/login', start);

      assert.equal(result.status, 200, `Login HTTP ${result.status} ${result.payload.code ?? ''}`);
      assert.equal(result.payload.data.user.username, account.username);
      await until(() => evaluate('location.pathname !== "/"'), 'workspace navigation');

      return result.payload.data;
    }

    async function openChat() {
      await until(() => evaluate(`Boolean(${dom(launcher)})`), 'manager assistant');
      await click(launcher);
    }

    async function ask(question, timeout) {
      const first = events.length;

      await type(form, question, true);
      const sendButton = 'button[aria-label="Gửi câu hỏi"]';

      await until(() => evaluate(`!${dom(sendButton)}.disabled`), 'send enabled');
      await click(sendButton);
      const result = await response(`${prefix}/questions`, first, timeout);
      const answer = result.payload.data?.text;
      const panel = '#management-assistant';

      if (answer) {
        await until(
          () => evaluate(`${dom(panel)}.innerText.includes(${JSON.stringify(answer)})`),
          'answer in DOM',
        );
      } else if (result.status >= 400) {
        await until(() => evaluate(`Boolean(${dom(`${panel} [role=alert]`)})`), 'error in DOM');
      }

      return result;
    }

    const manager = await login(accounts.manager);

    assert.equal(manager.user.role.code, 'MANAGER');
    await openChat();
    const token = manager.accessToken;
    const branches = await get(token, '/branches?status=ACTIVE&limit=100');

    assert.equal(branches.status, 200);
    const [branch, otherBranch] = branches.value.data;

    assert.ok(branch && otherBranch, 'Two source branches required');

    const routeById = {
      branches: '/branches?status=ACTIVE&limit=1',
      stock: '/inventory?limit=1',
      stockBranch: `/inventory?limit=1&branchId=${branch.id}`,
      stockOther: `/inventory?limit=1&branchId=${otherBranch.id}`,
      revenue: `/dashboard/branch-performance?${dateRange}`,
      revenueBranch: `/dashboard/branch-performance?${dateRange}&branchId=${otherBranch.id}`,
      profit: `/reports/profit?${dateRange}`,
      failed: '/deliveries?status=FAILED&limit=1',
      employees: '/users?status=ACTIVE&limit=1',
      orders: '/orders?limit=1',
      warehouses: '/warehouses?status=ACTIVE&limit=1',
    };
    const outcomes = [];

    for (const fixture of fixtures) {
      const guide = approved.find((sample) => sample.id === fixture.id);
      const question = (fixture.question || guide.question)
        .replace('${branch}', branch.name)
        .replace('${otherBranch}', otherBranch.name);
      const route = routeById[fixture.api];
      const comparison = route ? await get(token, route) : undefined;
      const result = await ask(question, fixture.kind === 'summary' ? 180_000 : undefined);
      const { status, payload } = result;
      const data = payload.data;
      let expected;
      let passed;
      let checkedAgainst;

      if (fixture.kind === 'number') {
        if (comparison.status === 200) {
          const value = comparison.value;

          expected = fixture.api.startsWith('revenue')
            ? value.data.reduce((sum, row) => sum + Number(row.revenue), 0)
            : fixture.api === 'profit'
              ? Number(value.data.grossProfit)
              : value.meta?.total;
        }

        const amountForms =
          expected === undefined ? [] : [fmt.format(expected), String(Math.round(expected))];
        const inText = amountForms.some((amount) =>
          new RegExp(`(^|[^\\d.])${amount.replace(/\./g, '\\.')}([^\\d.]|$)`).test(
            data?.text ?? '',
          ),
        );

        passed = status === 200 && data?.status === 'answered' && inText;

        if (passed && ['stockBranch', 'revenueBranch', 'stockOther'].includes(fixture.api)) {
          passed = data.text.includes(
            fixture.api === 'stockBranch' ? branch.name : otherBranch.name,
          );
        }
      } else if (fixture.kind === 'guide') {
        passed = status === 200 && data?.sources?.some((source) => source.href === guide.source);

        if (passed) {
          passed =
            await evaluate(`Array.from(document.querySelectorAll('#management-assistant a')).some(link =>
             new URL(link.href).pathname.replace(/\\/$/, '') === ${JSON.stringify(guide.source)})`);
        }
      } else if (fixture.code) {
        passed = payload.code === fixture.code;
      } else if (fixture.kind === 'clarify') {
        passed = data?.status === 'insufficient' && data.text.includes(fixture.contains);
      } else if (fixture.kind === 'comparison') {
        const ids = [branch.id, otherBranch.id];
        const values = await Promise.all(
          ids.map((id) => get(token, `/dashboard/branch-performance?${dateRange}&branchId=${id}`)),
        );
        const byBranch = Object.fromEntries(
          values.map(({ status: apiStatus, value }, index) => [
            ids[index],
            apiStatus === 200
              ? value.data.reduce((sum, row) => sum + Number(row.revenue), 0)
              : null,
          ]),
        );

        checkedAgainst = Object.fromEntries(
          ids.map((id, index) => [[branch, otherBranch][index].name, byBranch[id]]),
        );
        const returned = data?.branchValues ?? [];

        passed =
          status === 200 &&
          returned.length === 2 &&
          ids.every(
            (id) =>
              byBranch[id] !== null &&
              returned.some((row) => row.branchId === id && Number(row.value) === byBranch[id]),
          );
      } else if (fixture.kind === 'summary') {
        const alerts = await get(token, '/dashboard/inventory-alerts');
        const oracle = JSON.parse(process.env.IKIOT_QA_ATTENTION_ORACLE || '{}');

        if (alerts.status === 200) {
          checkedAgainst = {
            ...oracle,
            lowStock: alerts.value.data.lowStock.length,
            outOfStock: alerts.value.data.outOfStock.length,
          };
        } else if (alerts.value.code === 'RESULT_TOO_LARGE' && Number.isInteger(oracle.lowStock)) {
          checkedAgainst = oracle;
        }

        const summary = data?.attentionCounts;

        passed =
          status === 200 &&
          Boolean(checkedAgainst) &&
          summary?.lowStock === checkedAgainst.lowStock &&
          summary?.outOfStock === checkedAgainst.outOfStock &&
          Number.isInteger(summary?.lateDeliveries) &&
          (checkedAgainst.lateDeliveries == null ||
            summary.lateDeliveries === checkedAgainst.lateDeliveries) &&
          data.sources.length === 2;
      } else {
        passed = status === 200 && data?.status === 'answered';
      }

      outcomes.push({
        id: fixture.id,
        question,
        status,
        result: passed ? 'pass' : 'gap',
        answer: data?.text ?? payload.message,
        code: payload.code,
        source: data?.sources?.[0]?.href,
        retrieval: data?.retrieval,
        explanation: Boolean(data?.explanation),
        api: route?.split('?')[0],
        apiStatus: comparison?.status,
        apiValue: expected,
        checkedAgainst,
      });
      console.log(`${passed ? 'pass' : 'gap'} ${fixture.id}`);
    }

    const reportPath = process.env.IKIOT_QA_REPORT || 'ikiot-qa-report.json';

    writeFileSync(reportPath, JSON.stringify({ outcomes }, null, 2));
    const staff = await login(accounts.staff);

    assert.notEqual(staff.user.role.code, 'MANAGER');
    await until(
      () =>
        evaluate('!document.querySelector("form.auth-form") && document.readyState === "complete"'),
      'staff workspace',
    );
    const noStaffChat = await evaluate(`!${dom(launcher)}`);
    const staffRequest = await evaluate(`fetch('/api/v1${prefix}/questions', {
      method: 'POST', headers: {'Content-Type':'application/json', Authorization:${JSON.stringify(`Bearer ${staff.accessToken}`)}},
      body: '{"question":"Có bao nhiêu chi nhánh?"}'
    }).then(async response=>[response.status,(await response.json()).code])`);

    const outsider = await login(accounts.otherManager);

    assert.equal(outsider.user.role.code, 'MANAGER');
    assert.notEqual(outsider.user.businessId, manager.user.businessId);
    const outsiderBranches = await get(outsider.accessToken, '/branches?status=ACTIVE&limit=100');
    const ownTotal = outsiderBranches.value.meta?.total;

    await openChat();
    const outsiderAnswer = await ask('Có bao nhiêu chi nhánh?');
    const boundary = await ask(`Kiểm tra tồn kho tại ${branch.name}`);
    const authorization = {
      staffLauncherHidden: noStaffChat,
      staffApiStatus: staffRequest[0],
      staffApiCode: staffRequest[1],
      otherTenantApiBranches: ownTotal,
      otherTenantAnswer: outsiderAnswer.payload.data?.text,
      crossTenantStatus: boundary.status,
      crossTenantCode: boundary.payload.code,
    };
    const report = { outcomes, authorization };

    writeFileSync(reportPath, JSON.stringify(report, null, 2));
    assert.equal(noStaffChat, true);
    assert.equal(staffRequest[0], 403);
    assert.equal(outsiderBranches.status, 200);
    assert.notEqual(
      ownTotal,
      branches.value.meta.total,
      'Tenant test requires different branch totals',
    );
    assert.match(outsiderAnswer.payload.data.text, new RegExp(`(^|\\D)${ownTotal} chi nhánh`));
    assert.equal(boundary.status, 422);
    assert.equal(boundary.payload.code, 'LOCATION_UNKNOWN');
    console.log(`Completed ${outcomes.length} questions and tenant isolation checks`);
  } finally {
    socket.close();
  }
}

void main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
