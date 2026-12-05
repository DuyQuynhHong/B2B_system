import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { ManagementExplanation } from './management-explanation.service.js';
import { grounded } from './management-grounding.js';

const evidence = grounded(
  'Cảnh báo tồn kho',
  'Có 17 lượt SKU dưới ngưỡng.',
  'Có 2 lượt SKU hết tồn.',
);

function service(apiKey = 'stub-key') {
  return new ManagementExplanation(
    new ConfigService({ OPENAI_API_KEY: apiKey, MANAGEMENT_ASSISTANT_MODEL: 'stub-model' }),
  );
}

function output(template: string, status = 'completed') {
  return Response.json({
    status,
    output: [{ content: [{ type: 'output_text', text: JSON.stringify({ template }) }] }],
  });
}

test('OpenAI receives only approved evidence and can order its presentation', async (t) => {
  const fetcher = t.mock.method(
    globalThis,
    'fetch',
    async (_url: string | URL, request?: RequestInit) => {
      const payload = JSON.parse(String(request?.body));

      assert.equal(payload.store, false);
      assert.deepEqual(JSON.parse(payload.input), {
        topic: 'Cảnh báo tồn kho',
        evidence: { F1: 'Có 17 lượt SKU dưới ngưỡng.', F2: 'Có 2 lượt SKU hết tồn.' },
      });

      return output('Điểm cần chú ý: [[F2]] Ngoài ra: [[F1]]');
    },
  );

  assert.equal(
    await service().explain(evidence),
    'Điểm cần chú ý: Có 2 lượt SKU hết tồn. Ngoài ra: Có 17 lượt SKU dưới ngưỡng.',
  );
  assert.equal(fetcher.mock.callCount(), 1);
});

test('unsupported facts, unknown references, incomplete output and provider failures fall back', async (t) => {
  const unsupported = 'Có 99 SKU hết tồn. [[F1]]';
  const responses = [
    output(unsupported),
    output(unsupported),
    output('[[F3]]'),
    output('[[F3]]'),
    output('[[F1]] [[F1]]'),
    output('[[F1]] [[F1]]'),
    output('[[F1]]', 'incomplete'),
    new Response('', { status: 429 }),
  ];
  const fetcher = t.mock.method(globalThis, 'fetch', async () => responses.shift()!);

  for (let index = 0; index < 5; index++) {
    assert.equal(await service().explain(evidence), undefined);
  }

  assert.equal(await service('').explain(evidence), undefined);
  assert.equal(await service().explain(), undefined);
  assert.equal(fetcher.mock.callCount(), 8);
});

test('a timeout is retried within the same question', async (t) => {
  const fetcher = t.mock.method(globalThis, 'fetch', async () => output('[[F1]]'));

  fetcher.mock.mockImplementationOnce(async () => {
    throw new DOMException('Request timed out', 'TimeoutError');
  });

  assert.equal(await service().explain(evidence), 'Có 17 lượt SKU dưới ngưỡng.');
  assert.equal(fetcher.mock.callCount(), 2);
});

test('a temporary provider failure gets at most one retry', async (t) => {
  const fetcher = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }));

  assert.equal(await service().explain(evidence), undefined);
  assert.equal(fetcher.mock.callCount(), 2);
});

test('an invalid first template can recover using a valid second template', async (t) => {
  const fetcher = t.mock.method(globalThis, 'fetch', async () => output('[[F2]]'));

  fetcher.mock.mockImplementationOnce(async () => output('Tự thêm khuyến nghị [[F2]]'));

  assert.equal(await service().explain(evidence), 'Có 2 lượt SKU hết tồn.');
  assert.equal(fetcher.mock.callCount(), 2);
});
