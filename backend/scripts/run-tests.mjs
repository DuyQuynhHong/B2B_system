import { spawn } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../src/', import.meta.url));
const compiledSource = fileURLToPath(new URL('../dist-test/src/', import.meta.url));

async function findTests(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);

      if (entry.isDirectory()) {
        return findTests(path);
      }

      return entry.isFile() && entry.name.endsWith('.test.ts') ? [path] : [];
    }),
  );

  return files.flat();
}

const tests = (await findTests(source)).map((sourceFile) =>
  join(compiledSource, relative(source, sourceFile).replace(/\.ts$/, '.js')),
);

if (tests.length === 0) {
  throw new Error('No compiled tests found');
}

const child = spawn(process.execPath, ['--test', ...tests], { stdio: 'inherit' });

child.on('error', (error) => {
  console.error(error);
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
