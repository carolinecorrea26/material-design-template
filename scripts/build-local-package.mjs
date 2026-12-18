import { execFile } from 'node:child_process';
import { access, chmod, copyFile, cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

if (process.platform !== 'darwin') throw new Error('Build the macOS local package on a Mac.');

const exec = promisify(execFile);
const output = resolve('dist');
const license = join(dirname(dirname(process.execPath)), 'LICENSE');
await access(license).catch(() => {
  throw new Error('Build with the Node.js distribution from .nvmrc, including its LICENSE file.');
});

const folderName = 'Material Portal Local Preview';
const archiveName = `material-portal-local-macos-${process.arch}.zip`;
const staging = await mkdtemp(join(output, '.local-preview-'));
try {
  const folder = join(staging, folderName);
  const runtime = join(folder, '.runtime');
  const launcher = join(folder, 'Open Admin Center.command');
  await mkdir(runtime, { recursive: true });
  const html = await readFile(join(output, 'standalone', 'admin-center.html'), 'utf8');
  if (!html.includes('<head>')) throw new Error('The standalone HTML is missing its head element.');
  await Promise.all([
    writeFile(join(folder, 'admin-center.html'), html.replace('<head>', '<head><meta name="portal-local-storybook" content="bundled">')),
    cp('storybook-static', join(folder, 'storybook'), { recursive: true }),
    copyFile(join(import.meta.dirname, 'serve-local-package.mjs'), join(folder, 'serve-local-package.mjs')),
    copyFile(process.execPath, join(runtime, 'node')),
    copyFile(license, join(runtime, 'LICENSE')),
    writeFile(launcher, '#!/bin/sh\nset -eu\ncd "$(dirname "$0")"\nexec ./.runtime/node ./serve-local-package.mjs "$@"\n', { mode: 0o755 }),
    writeFile(join(folder, 'Open Me.txt'), 'Double-click Open Admin Center.command to open the local preview in your browser.\nKeep its Terminal window open while you use Admin Center, site prototypes, and Storybook.\nPress Control-C in that window when you are finished.\n'),
  ]);
  await chmod(join(runtime, 'node'), 0o755);
  const archive = join(staging, archiveName);
  await exec('/usr/bin/zip', ['-q', '-r', archive, folderName], { cwd: staging });
  const destination = join(output, archiveName);
  await rename(archive, destination);
  console.log(`Local preview package: ${destination}`);
} finally {
  await rm(staging, { recursive: true, force: true });
}
