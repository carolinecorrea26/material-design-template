import { build } from 'vite';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';

const publicRoot = resolve('public');
const mimeTypes = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };
const assets = new Map();
async function embedAsset(url) {
  if (assets.has(url)) return assets.get(url);
  if (!url.startsWith('/') || url.startsWith('//') || !mimeTypes[extname(url)]) return url;
  const path = resolve(publicRoot, '.' + url);
  if (!path.startsWith(publicRoot + sep) || !existsSync(path)) return url;
  const result = `data:${mimeTypes[extname(url)]};base64,${(await readFile(path)).toString('base64')}`;
  assets.set(url, result);
  return result;
}
function collectCatalogAssets(value, urls) {
  if (typeof value === 'string' && value.startsWith('/')) urls.add(value);
  if (value && typeof value === 'object') {
    for (const item of Object.values(value)) collectCatalogAssets(item, urls);
  }
}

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
const catalogText = await readFile(resolve('public/catalog/portal.json'), 'utf8');
const fastTrack = await readFile(resolve(publicRoot, 'fast-track', 'index.html'), 'utf8');
const catalogHash = createHash('sha256').update(catalogText).digest('hex');
// Include assets referenced by the compiled application and the public catalog.
// Keep authored URLs intact for the fresh-start compiler and its validations.
const urls = new Set([...code.matchAll(/(["'`])(\/[^"'`\\\r\n]+\.(?:svg|png|jpe?g|gif|webp|ico|woff2?|pdf))\1/g)].map(([, , url]) => url));
collectCatalogAssets(JSON.parse(catalogText), urls);
await Promise.all([...urls].map(embedAsset));
let css = output.filter(item => item.type === 'asset' && item.fileName.endsWith('.css')).map(item => String(item.source)).join('\n');
for (const match of [...css.matchAll(/url\(["']?(\/[^)'"\s]+)["']?\)/g)]) css = css.replaceAll(match[0], `url("${await embedAsset(match[1])}")`);
const logo = await embedAsset('/favicon.svg');
const boot = `
if (!location.hash || location.hash === '#') location.replace(location.href.split('#')[0] + '#/admin-center');
const standaloneAssets = new Map(JSON.parse(document.getElementById('standalone-assets').textContent));
function localResources(root) {
  for (const media of root.querySelectorAll('[src^="/"], [poster^="/"]')) {
    for (const attribute of ['src', 'poster']) {
      const embedded = standaloneAssets.get(media.getAttribute(attribute));
      if (embedded) media.setAttribute(attribute, embedded);
    }
  }
  // Ordinary anchors within the prototype must keep pointing into this same file.
  for (const link of root.querySelectorAll('a[href^="/"]')) {
    const href = link.getAttribute('href');
    const embedded = standaloneAssets.get(href);
    if (embedded) link.setAttribute('href', embedded);
    else if (!href.startsWith('//')) link.setAttribute('href', location.href.split('#')[0] + '#' + href);
  }
  for (const link of root.querySelectorAll('a[href^="#"]')) {
    const href = link.getAttribute('href');
    if (!href.startsWith('#/')) link.setAttribute('href', location.href.split('#')[0] + '#' + location.hash.slice(1).split('#')[0] + href);
  }
}
new MutationObserver(() => localResources(document.body)).observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'src', 'poster']});
`;
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="portal-catalog-sha256" content="${catalogHash}"><title>Admin Center</title><link rel="icon" href="${logo}"><style>${css.replaceAll('</style', '<\\/style')}</style></head>
<body><noscript>Enable JavaScript to open Admin Center.</noscript><div id="root"></div>
<script id="standalone-catalog" type="application/json">${catalogText.replaceAll('<', '\\u003c')}</script>
<script id="standalone-assets" type="application/json">${JSON.stringify([...assets]).replaceAll('<', '\\u003c')}</script>
<script id="standalone-fast-track" type="application/json">${JSON.stringify(fastTrack).replaceAll('<', '\\u003c')}</script>
<script>${boot}${code.replaceAll('</script', '<\\/script')}</script></body></html>`;
await mkdir(resolve('dist/standalone'), { recursive: true });
const destination = resolve('dist/standalone/admin-center.html');
await writeFile(destination, html);
console.log(`Standalone Admin Center: ${destination} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(1)} MB)`);
