import { createHash } from 'node:crypto';
import { readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { posix, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { init, parse } from 'es-module-lexer';

const source = resolve('storybook-static');
const standalone = resolve('dist/standalone/admin-center.html');
const destination = resolve('dist/material-portal-offline.html');
const paths = new Set((await readdir(source, { recursive: true, withFileTypes: true }))
  .filter(file => file.isFile())
  .map(file => resolve(file.parentPath, file.name).slice(source.length + 1).split(sep).join('/')));

const catalog = await readFile('public/catalog/portal.json');
const storybookCatalog = await readFile(resolve(source, 'catalog/portal.json'));
const portal = await readFile(standalone, 'utf8');
const digest = createHash('sha256').update(catalog).digest('hex');
if (!catalog.equals(storybookCatalog) || !portal.includes(`name="portal-catalog-sha256" content="${digest}"`)) {
  throw new Error('Build the Portal and Storybook from the same catalog before packaging.');
}

const mimeTypes = {
  '.css': 'text/css', '.gif': 'image/gif', '.html': 'text/html', '.ico': 'image/x-icon', '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg', '.js': 'text/javascript', '.json': 'application/json', '.md': 'text/plain',
  '.pdf': 'application/pdf', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.xml': 'application/xml',
};
const modulePaths = new Set();

function localPath(from, reference) {
  return reference.startsWith('/') ? reference.slice(1) : posix.join(posix.dirname(from), reference);
}

function rewriteImports(code, path) {
  const imports = parse(code, path)[0];
  for (const { n: reference, s: start, e: end, d: dynamic } of imports.toReversed()) {
    if (!reference?.startsWith('.') && !reference?.startsWith('/')) continue;
    const target = localPath(path, reference);
    if (!paths.has(target)) throw new Error(`Missing Storybook module ${target} imported by ${path}`);
    modulePaths.add(target);
    const name = `offline-storybook/${target}`;
    code = code.slice(0, start) + (dynamic >= 0 ? JSON.stringify(name) : name) + code.slice(end);
  }
  return code;
}

function replaceRequired(code, before, after, path) {
  if (!code.includes(before)) throw new Error(`Storybook changed its offline integration point in ${path}.`);
  return code.replace(before, after);
}

function prepareJavaScript(text, path) {
  let code = rewriteImports(text, path);
  if (path === 'sb-manager/globals-runtime.js') {
    // Storybook needs an absolute URL for Copy Link on file: where origin is null.
    code = replaceRequired(code, 'originAddress = scope.window.location.origin + pathname',
      'originAddress = globalThis.portalStorybookFile', path);
  }
  if (path.startsWith('assets/preload-helper-')) {
    // JavaScript is resolved by the import map. Load Vite's lazy CSS from the embedded files.
    const [, initialize, preload] = /export\{(\w+) as n,(\w+) as t\};\s*$/.exec(code) ?? [];
    if (!preload) throw new Error(`Unrecognized Vite preload helper in ${path}.`);
    return `function ${initialize}(){}\nfunction ${preload}(load, dependencies){return globalThis.portalStorybookPreload(load, dependencies)}\nexport{${initialize} as n,${preload} as t};`;
  }
  return code.replace(/new URL\((['"`])([^'"`]+)\1,\s*import\.meta\.url\)\.href/g, (expression, _quote, reference) => {
    const target = localPath(path, reference);
    return paths.has(target) ? `globalThis.portalStorybookAsset(${JSON.stringify(target)})` : expression;
  });
}

await init;
const documents = new Map();
for (const path of ['index.html', 'iframe.html']) {
  const html = await readFile(resolve(source, path), 'utf8');
  for (const [, src] of html.matchAll(/<script\s+type="module"[^>]*\s+src="([^"]+)"/g)) {
    modulePaths.add(localPath(path, src));
  }
  documents.set(path, html.replace(/(<script\s+type="module">)([\s\S]*?)(<\/script>)/g,
    (_match, start, code, end) => start + rewriteImports(code, path) + end));
}
const modules = new Map();
for (const path of modulePaths) {
  modules.set(path, prepareJavaScript(await readFile(resolve(source, path), 'utf8'), path));
}

const entries = [];
for (const path of [...paths].sort()) {
  const type = mimeTypes[posix.extname(path)];
  if (!type || path === 'catalog/portal.json') continue;
  if (type === 'text/javascript' && !modules.has(path)) continue;
  const text = modules.get(path) ?? documents.get(path);
  const data = text === undefined ? await readFile(resolve(source, path)) : Buffer.from(text);
  const compressed = type.startsWith('text/') || type === 'application/json';
  entries.push([path, type, compressed, (compressed ? gzipSync(data) : data).toString('base64')]);
}

const runtime = await readFile(new URL('./offline-storybook-runtime.js', import.meta.url), 'utf8');
const bootStart = '<script>\nif (!location.hash';
const bootEnd = '</script></body></html>';
if (!portal.includes(bootStart) || !portal.endsWith(bootEnd)) throw new Error('Unrecognized standalone Portal HTML.');
const start = portal.indexOf(bootStart);
const head = portal.slice(0, start).replace('<head>', '<head><meta name="portal-offline-storybook" content="embedded">');
const application = portal.slice(start + '<script>'.length, -bootEnd.length);
const mode = `const storybookQuery = new URLSearchParams(location.search);
const storybookPage = storybookQuery.has('id') && ['story', 'docs'].includes(storybookQuery.get('viewMode')) ? 'iframe.html'
  : storybookQuery.get('path')?.startsWith('/') ? 'index.html' : null;`;
const html = `${head}<script id="offline-storybook-files" type="application/json">${JSON.stringify(entries)}</script>
<script>${runtime}\n${mode}\nif (storybookPage) { loadOfflineStorybook(storybookPage).catch(showOfflineStorybookError); } else {${application}\n}${bootEnd}`;
await writeFile(destination + '.tmp', html);
await rename(destination + '.tmp', destination);
console.log(`Offline Portal and Storybook: ${destination} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(1)} MiB)`);
