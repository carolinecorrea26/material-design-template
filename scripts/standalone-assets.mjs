import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const publicRoot = resolve('public');
const mimeTypes = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.xml': 'application/xml' };
const assets = new Map();

export async function embedPublicAsset(url) {
  if (assets.has(url)) return assets.get(url);
  const mime = mimeTypes[extname(url)];
  if (!url.startsWith('/') || url.startsWith('//') || !mime) return url;
  const path = resolve(publicRoot, '.' + url);
  if (!path.startsWith(publicRoot + sep) || !existsSync(path)) return url;
  const embedded = readFile(path).then(bytes => `data:${mime};base64,${bytes.toString('base64')}`);
  assets.set(url, embedded);
  return embedded;
}

export async function standaloneAssets() {
  const paths = ['favicon.svg', 'logo.svg', 'icons.svg', 'docusign.png', 'quote.jpg'];
  for (const directory of ['client', 'images', 'prototype', 'storybook']) {
    const entries = await readdir(resolve(publicRoot, directory), { recursive: true, withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile()) paths.push(entry.parentPath.slice(publicRoot.length + 1) + '/' + entry.name);
    }
  }
  const entries = await Promise.all(paths.sort().map(async path => ['/' + path, await embedPublicAsset('/' + path)]));
  return Object.fromEntries(entries.filter(([path, value]) => path !== value));
}
