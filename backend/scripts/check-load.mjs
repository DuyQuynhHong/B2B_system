import { performance } from 'node:perf_hooks';

const base = new URL(process.env.LOAD_BASE_URL ?? 'http://127.0.0.1:3000');
const paths = (process.env.LOAD_PATHS ?? '/api/v1/health/ready').split(',');
const requests = Number(process.env.LOAD_REQUESTS ?? 100);
const concurrency = Number(process.env.LOAD_CONCURRENCY ?? 5);

if (
  !Number.isInteger(requests) ||
  requests < 1 ||
  requests > 10000 ||
  !Number.isInteger(concurrency) ||
  concurrency < 1 ||
  concurrency > 50
) {
  throw new Error('Use 1–10000 requests and 1–50 workers');
}

for (const path of paths) {
  if (!path.startsWith('/api/v1/') || new URL(path, base).origin !== base.origin) {
    throw new Error('LOAD_PATHS must contain only /api/v1/ paths on the target origin');
  }
}

const timings = [];
const statuses = {};
let next = 0;
const started = performance.now();

await Promise.all(
  Array.from({ length: concurrency }, async () => {
    while (next < requests) {
      const index = next++;
      const before = performance.now();

      try {
        const response = await fetch(new URL(paths[index % paths.length], base), {
          method: 'GET',
          headers: process.env.LOAD_TOKEN
            ? { authorization: `Bearer ${process.env.LOAD_TOKEN}` }
            : {},
          signal: AbortSignal.timeout(30000),
        });

        await response.arrayBuffer();
        statuses[response.status] = (statuses[response.status] ?? 0) + 1;
      } catch {
        statuses.networkError = (statuses.networkError ?? 0) + 1;
      }

      timings.push(performance.now() - before);
    }
  }),
);

timings.sort((a, b) => a - b);
const duration = performance.now() - started;
const percentile = (value) => Math.round(timings[Math.ceil(timings.length * value) - 1]);

process.stdout.write(
  `${JSON.stringify(
    {
      requests,
      concurrency,
      statuses,
      durationMs: Math.round(duration),
      requestsPerSecond: Number(((requests * 1000) / duration).toFixed(2)),
      p50Ms: percentile(0.5),
      p95Ms: percentile(0.95),
      p99Ms: percentile(0.99),
    },
    null,
    2,
  )}\n`,
);

if (Object.keys(statuses).some((status) => !/^2\d\d$/.test(status))) {
  process.exitCode = 1;
}
