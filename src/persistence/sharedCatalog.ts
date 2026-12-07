import { validatePhoneFieldBindings } from "../domain/phoneFields";
import type { AnalyticsTag } from '../domain/analytics';
import { effectiveSiteSnapshotTables, normalizedSnapshotTables } from './catalogTables';
import { localSnapshotRevision, validateSnapshotData, type SnapshotTable } from './snapshot';
import type { DatabaseSchema } from './types';
import { validateIdentityCatalog } from './identityCatalog';
import { validateComponentStructure } from '../domain/componentCatalog';
import { portalDatabaseEnabled } from '../services/portalClient';
import { canonicalSiteKey, normalizeSiteReferences } from '../domain/siteIdentity.mjs';

export type CatalogScope = { siteScope?: readonly string[] };
export type SharedCatalog = CatalogScope & {
  formatVersion: 1;
  data: Pick<DatabaseSchema, SnapshotTable>;
  analyticsTags: AnalyticsTag[];
};
export const sharedCatalogPath = 'catalog/portal.json';

export class PublishedCatalogMismatchError extends Error {
  constructor() {
    super('The published Library catalog does not match this Portal build.');
  }
}

/** A public configuration catalog, with no operational or account tables. */
export function validateSharedCatalog(value: unknown): SharedCatalog {
  let catalog = value as SharedCatalog;
  if (!catalog || catalog.formatVersion !== 1 || Object.keys(catalog).some(key => !['formatVersion', 'data', 'analyticsTags', 'siteScope'].includes(key)) || !Array.isArray(catalog.analyticsTags)) throw new Error('Invalid shared JSON catalog.');
  if (catalog.siteScope !== undefined && (!Array.isArray(catalog.siteScope) || catalog.siteScope.some(key => typeof key !== 'string' || !key.trim()) || new Set(catalog.siteScope).size !== catalog.siteScope.length)) throw new Error('Invalid catalog Site scope');
  validateSnapshotData(catalog.data, [...new Set(normalizedSnapshotTables)]);
  if (catalog.data.sites.some(site => canonicalSiteKey(site.key) !== site.key)
    || catalog.siteScope?.some(key => canonicalSiteKey(key) !== key)) catalog = normalizeSiteReferences(catalog);
  if (catalog.siteScope && new Set(catalog.siteScope).size !== catalog.siteScope.length) throw new Error('Conflicting Site keys in catalog scope');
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

export function prototypeCatalogData(catalog: SharedCatalog) {
  return Object.fromEntries([...new Set([...effectiveSiteSnapshotTables, 'components'] as const)].map(table => [table, catalog.data[table]])) as Pick<DatabaseSchema, typeof effectiveSiteSnapshotTables[number] | 'components'>;
}

function decompressCatalog(body: NonNullable<Response['body']>) {
  return new Response(body.pipeThrough(new DecompressionStream('gzip')));
}

/** One fetch per document load keeps the prototype and Library on one revision. */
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
      const bytes = await decompressCatalog(response.body).arrayBuffer();
      const hash = await crypto.subtle.digest('SHA-256', bytes);
      if (Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('') !== databaseCatalogHash) {
        throw new PublishedCatalogMismatchError();
      }
      return { ...validateSharedCatalog(JSON.parse(new TextDecoder().decode(bytes))), revision };
    }
    const catalog = validateSharedCatalog(await response.json());
    return { ...catalog, revision: await localSnapshotRevision({ ...catalog.data, analyticsTags: catalog.analyticsTags }) };
  })();
}

const embeddedCatalog = typeof document === 'undefined' ? null : document.getElementById('standalone-catalog');
export const readSharedCatalog = createSharedCatalogReader(
  embeddedCatalog
    ? async () => {
        const binary = atob(embeddedCatalog.textContent ?? '');
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
        return decompressCatalog(new Response(bytes).body!);
      }
    : (...args) => fetch(...args),
  import.meta.env.BASE_URL,
  !embeddedCatalog && portalDatabaseEnabled ? import.meta.env.PORTAL_CATALOG_SHA256 ?? '' : undefined,
);
