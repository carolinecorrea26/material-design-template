import { statSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { parseArgs } from 'node:util';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { testNamePattern: { type: 'string', short: 't' } },
});
const files = positionals.map(file => relative(process.cwd(), file).split(sep).join('/'));
const testPath = /^(?:src\/(?:[\w.-]+\/)*[\w.-]+\.test\.tsx?|scripts\/(?:[\w.-]+\/)*[\w.-]+\.test\.mjs)$/;
if (!files.length || files.some(file => !testPath.test(file) || !statSync(file, { throwIfNoEntry: false })?.isFile())) {
  console.error('Pass one or more test file paths, such as npm run test:focus -- src/pages/Receipt.test.tsx');
  process.exitCode = 1;
} else {
  // Keep the normal environment and setup while replacing the default suite's file list.
  const { startVitest } = await import('vitest/node');
  await startVitest('test', [], { run: true, include: files, testNamePattern: values.testNamePattern });
}
