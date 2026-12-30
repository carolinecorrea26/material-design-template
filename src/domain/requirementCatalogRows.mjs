import { libraryMetadata } from './provenance.ts';

export const scoped = (siteKey, extra) => ({ scope: 'site', siteKey, hostingAssociationKey: null, ...extra });
export const row = (table, key, sourceReference, extra) => ({ id: key, key, ...libraryMetadata(table, key, sourceReference), ...extra });
