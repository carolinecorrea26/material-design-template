import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const publicRoot = resolve('public');
const mimeTypes = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };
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

async function embedCatalogAssets(value) {
  if (typeof value === 'string') return embedPublicAsset(value);
  if (Array.isArray(value)) return Promise.all(value.map(embedCatalogAssets));
  if (value && typeof value === 'object') return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await embedCatalogAssets(item)])));
  return value;
}

export async function standaloneCatalogBytes(catalogText) {
  const catalog = await embedCatalogAssets(JSON.parse(catalogText));
  return Buffer.from(JSON.stringify(catalog), 'utf8');
}
