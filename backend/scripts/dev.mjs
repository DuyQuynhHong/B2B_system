import { spawn } from 'node:child_process';
import { join } from 'node:path';

const compiler = spawn(
  process.execPath,
  [join('..', 'node_modules', 'typescript', 'bin', 'tsc'), '--watch', '-p', 'tsconfig.build.json'],
  { cwd: process.cwd(), stdio: ['inherit', 'pipe', 'inherit'] },
);

let api;
let stopping = false;
let output = '';
let restart = Promise.resolve();
let retryTimer;

async function stopApi() {
  clearTimeout(retryTimer);

  if (api && api.exitCode === null) {
    const current = api;

    current.kill();
    await new Promise((resolve) => current.once('exit', resolve));
  }
}

async function startApi() {
  await stopApi();

  if (stopping) {
    return;
  }

  api = spawn(process.execPath, ['dist/src/main.js'], {
    cwd: process.cwd(),
    stdio: 'inherit',
  });
  const current = api;

  current.on('exit', (code) => {
    if (!stopping && api === current && !current.killed) {
      console.error(`API exited with code ${code}. Retrying in 2 seconds.`);
      retryTimer = setTimeout(() => {
        restart = restart.then(startApi);
      }, 2000);
    }
  });
}

compiler.stdout.on('data', (chunk) => {
  const value = chunk.toString();

  process.stdout.write(value);
  output += value;
  const lines = output.split(/\r?\n/);

  output = lines.pop() ?? '';

  for (const line of lines) {
    if (/Found 0 errors?\. Watching for file changes\./.test(line)) {
      restart = restart.then(startApi);
    }
  }
});

compiler.on('exit', (code) => {
  stopping = true;
  void stopApi();
  process.exitCode = code ?? 1;
});

compiler.on('error', (error) => {
  console.error(error);
  stopping = true;
  void stopApi();
  process.exitCode = 1;
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopping = true;
    void stopApi();
    compiler.kill(signal);
  });
}
