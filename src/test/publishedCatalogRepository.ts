import { localSnapshotRevision, type SnapshotTable } from '../persistence/snapshot';
import type { DatabaseSchema } from '../persistence/types';
import { createPortalDataRepository } from '../repositories/portalDataRepository';
import { readSharedCatalogFile } from './sharedCatalogFile';

export function publishedCatalogRepository() {
  const catalog = readSharedCatalogFile();
  return createPortalDataRepository({
    async readSnapshot<T extends SnapshotTable>(tables: readonly T[]) {
      const data = Object.fromEntries(tables.map(table => [table, catalog.data[table]])) as Pick<DatabaseSchema, T>;
      return { formatVersion: 1, consistency: 'single-read', revision: await localSnapshotRevision(data), data };
    },
  });
}
