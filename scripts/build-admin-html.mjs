import { build } from 'vite';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { standaloneAssets } from './standalone-assets.mjs';
import { packStorybook } from './standalone-storybook.mjs';

// Use the ordinary application and its validated public catalog, without mock APIs.
const result = await build({
  base: './',
  publicDir: false,
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.VITE_STANDALONE_HTML': 'true', 'import.meta.env.VITE_MOCK_PLATFORM_ENABLED': 'false' },
  build: { write: false, cssCodeSplit: false, lib: { entry: resolve('src/main.tsx'), name: 'AdminCenter', formats: ['iife'] } },
});
const output = (Array.isArray(result) ? result : [result]).flatMap(item => item.output);
const chunks = output.filter(item => item.type === 'chunk');
if (chunks.length !== 1) throw new Error('Standalone build must contain exactly one JavaScript bundle.');
const code = chunks[0].code;
const css = output.filter(item => item.type === 'asset' && item.fileName.endsWith('.css')).map(item => String(item.source)).join('\n');
const catalogText = await readFile(resolve('public/catalog/portal.json'), 'utf8');
const catalogHash = createHash('sha256').update(catalogText).digest('hex');
const catalog = gzipSync(catalogText).toString('base64');
const [storybookArchive, bootResult, assets] = await Promise.all([
  packStorybook(catalogText),
  build({ configFile: false, publicDir: false, logLevel: 'warn', build: {
    write: false, lib: { entry: resolve('src/app/standalone.ts'), name: 'Standalone', formats: ['iife'] },
  } }),
  standaloneAssets(),
]);
const boot = (Array.isArray(bootResult) ? bootResult : [bootResult]).flatMap(item => item.output)
  .find(item => item.type === 'chunk').code;
const pack = value => gzipSync(JSON.stringify(value)).toString('base64');
const app = pack({ script: code, style: css });
const storybook = pack(storybookArchive);
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="portal-catalog-sha256" content="${catalogHash}"><title>Admin Center — Local Prototype</title><link rel="icon" href="${assets['/favicon.svg']}"></head>
<body><noscript>Enable JavaScript to open Admin Center.</noscript><div id="root"></div>
<script id="standalone-catalog" type="application/gzip">${catalog}</script>
<script id="standalone-app" type="application/gzip">${app}</script>
<script id="standalone-storybook" type="application/gzip">${storybook}</script>
<script id="standalone-assets" type="application/gzip">${pack(assets)}</script>
<script>${boot.replaceAll('</script', '<\\/script')}</script></body></html>`;
await mkdir(resolve('dist/standalone'), { recursive: true });
const destination = resolve('dist/standalone/admin-center.html');
await writeFile(destination, html);
console.log(`Standalone Admin Center: ${destination} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(1)} MiB)`);
