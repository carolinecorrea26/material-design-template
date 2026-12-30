import { validatePhoneFieldBindings } from "../domain/phoneFields";
import type { AnalyticsTag } from '../domain/analytics';
import { effectiveSiteSnapshotTables, normalizedSnapshotTables } from './catalogTables';
import { localSnapshotRevision, validateSnapshotData, type SnapshotTable } from './snapshot';
import type { DatabaseSchema } from './types';
import { validateIdentityCatalog } from './identityCatalog';
import { validateComponentStructure } from '../domain/componentCatalog';
import { portalDatabaseEnabled } from '../services/portalClient';
import { withFreshStartCatalog } from '../domain/freshStartCatalog';
import { canonicalSiteKey } from '../domain/siteIdentity.mjs';

export type CatalogScope = { siteScope?: readonly string[] };
export type SharedCatalog = CatalogScope & {
  formatVersion: 1;
  data: Pick<DatabaseSchema, SnapshotTable>;
  analyticsTags: AnalyticsTag[];
};
export const sharedCatalogPath = 'catalog/portal.json';
const compiledCatalogs = new WeakSet<SharedCatalog>();

export class PublishedCatalogMismatchError extends Error {
  constructor() {
    super('The published Library catalog does not match this Portal build.');
  }
}

/** A public configuration catalog, with no operational or account tables. */
export function validateSharedCatalog(value: unknown): SharedCatalog {
  const catalog = value as SharedCatalog;
  if (!catalog || catalog.formatVersion !== 1 || Object.keys(catalog).some(key => !['formatVersion', 'data', 'analyticsTags', 'siteScope'].includes(key)) || !Array.isArray(catalog.analyticsTags)) throw new Error('Invalid shared JSON catalog.');
  validateSiteScope(catalog.siteScope);
  validateSnapshotData(catalog.data, [...new Set(normalizedSnapshotTables)]);
  validateIdentityCatalog(catalog.data);
  validateComponentStructure(catalog.data.components);
  for (const row of [...catalog.data.pages, ...catalog.data.fields]) {
    if (typeof row.definition.displayName !== 'string' || !row.definition.displayName.trim()) throw new Error(`Missing catalog display name: ${row.key}`);
  }
  const fieldIds = catalog.data.fields.map(row => row.definition.id);
  if (new Set(fieldIds).size !== fieldIds.length) throw new Error("Duplicate field binding ID");
  validatePhoneFieldBindings(catalog.data.fields.map(row => row.definition));
  for (const { key, definition } of catalog.data.fields) {
    const value = definition.defaultValue;
    if (value !== undefined && typeof value !== 'string' && typeof value !== 'boolean' && !(Array.isArray(value) && value.every(item => typeof item === 'string'))) throw new Error(`Invalid field default: ${key}`);
    if (value !== undefined && definition.options && (Array.isArray(value) ? value : [String(value)]).some(item => !definition.options!.some(option => option.value === item))) throw new Error(`Unknown field default option: ${key}`);
  }
  for (const { key, definition } of catalog.data.pages) {
    const keys = definition.inlineFieldKeys;
    if (keys !== undefined && (!Array.isArray(keys) || new Set(keys).size !== keys.length || keys.some(key => !catalog.data.fields.some(field => field.key === key)))) throw new Error(`Invalid inline page fields: ${key}`);
  }
  return catalog;
}

function validateSiteScope(scope: CatalogScope['siteScope']) {
  if (scope !== undefined && (!Array.isArray(scope) || scope.some(key => typeof key !== 'string' || !key.trim()) ||
      new Set(scope.map(canonicalSiteKey)).size !== scope.length)) throw new Error('Invalid catalog Site scope');
}

/** portal.json stores uncompiled catalog data. Compile it once where it is
 * loaded, so every consumer reads the same fresh-start tables. */
export function compileSharedCatalog(value: unknown): SharedCatalog {
  const catalog = value as SharedCatalog;
  if (!catalog || typeof catalog !== 'object' || !catalog.data) throw new Error('Invalid shared JSON catalog');
  validateSiteScope(catalog.siteScope);
  const compiled = validateSharedCatalog({ ...catalog, data: withFreshStartCatalog(catalog.data, undefined, catalog.siteScope) });
  compiledCatalogs.add(compiled);
  return compiled;
}

export function prototypeCatalogData(catalog: SharedCatalog) {
  return Object.fromEntries([...new Set([...effectiveSiteSnapshotTables, 'components'] as const)].map(table => [table, catalog.data[table]])) as Pick<DatabaseSchema, typeof effectiveSiteSnapshotTables[number] | 'components'>;
}

/** Only the exact loader result is known to be current. Detached snapshots
 * and edited story fixtures must resolve their own source and scope. */
export function compiledPrototypeCatalogData(catalog: SharedCatalog) {
  const data = prototypeCatalogData(catalog);
  return compiledCatalogs.has(catalog) ? data : withFreshStartCatalog(data, undefined, catalog.siteScope);
}

/** A successful fetch keeps the prototype and Library on one revision per document load. */
export function createSharedCatalogReader(fetcher: typeof fetch, baseUrl: string, databaseCatalogHash?: string) {
  let pending: Promise<SharedCatalog & { revision: string }> | undefined;
  return () => pending ??= (async () => {
    const database = databaseCatalogHash !== undefined;
    const response = await fetcher(database ? `/api/portal/catalog?revision=postgres:v1:sha256:${databaseCatalogHash}` : `${baseUrl}${sharedCatalogPath}`, { cache: 'no-cache' });
    if (database && response.status === 409) throw new PublishedCatalogMismatchError();
    if (!response.ok) throw new Error(`Shared JSON catalog unavailable (${response.status}).`);
    if (database) {
      const revision = response.headers.get('X-Portal-Catalog-Revision');
      if (!revision || !/^postgres:v1:sha256:[a-f0-9]{64}$/.test(revision) || !response.body) throw new Error('Invalid database catalog revision.');
      if (revision !== `postgres:v1:sha256:${databaseCatalogHash}`) throw new PublishedCatalogMismatchError();
      const content = new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
      const bytes = await content.arrayBuffer();
      const hash = await crypto.subtle.digest('SHA-256', bytes);
      if (Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('') !== databaseCatalogHash) {
        throw new PublishedCatalogMismatchError();
      }
      return Object.assign(compileSharedCatalog(JSON.parse(new TextDecoder().decode(bytes))), { revision });
    }
    const catalog = compileSharedCatalog(await response.json());
    return Object.assign(catalog, { revision: await localSnapshotRevision({ ...catalog.data, analyticsTags: catalog.analyticsTags }) });
  })().catch(error => {
    pending = undefined;
    throw error;
  });
}

const embeddedCatalog = typeof document === 'undefined' ? null : document.getElementById('standalone-catalog');
export const readSharedCatalog = createSharedCatalogReader(
  embeddedCatalog
    ? async () => new Response(embeddedCatalog.textContent, { headers: { 'Content-Type': 'application/json' } })
    : (...args) => fetch(...args),
  import.meta.env.BASE_URL,
  !embeddedCatalog && portalDatabaseEnabled ? import.meta.env.PORTAL_CATALOG_SHA256 ?? '' : undefined,
);
