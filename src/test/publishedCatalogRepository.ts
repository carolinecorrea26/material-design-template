import { readFileSync } from 'node:fs';
import { sharedCatalogPath, validateSharedCatalog } from '../persistence/sharedCatalog';
import { localSnapshotRevision, type SnapshotTable } from '../persistence/snapshot';
import type { DatabaseSchema } from '../persistence/types';
import { createPortalDataRepository } from '../repositories/portalDataRepository';

export function publishedCatalogRepository() {
  const catalog = validateSharedCatalog(JSON.parse(readFileSync(`public/${sharedCatalogPath}`, 'utf8')));
  return createPortalDataRepository({
    async readSnapshot<T extends SnapshotTable>(tables: readonly T[]) {
      const data = Object.fromEntries(tables.map(table => [table, catalog.data[table]])) as Pick<DatabaseSchema, T>;
      return { formatVersion: 1, consistency: 'single-read', revision: await localSnapshotRevision(data), data };
    },
  });
}
