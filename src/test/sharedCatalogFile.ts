import { readFileSync } from 'node:fs';
import { compileSharedCatalog, sharedCatalogPath } from '../persistence/sharedCatalog';

/** The deployment bundle as every consumer loads it: compiled once at the shared loader. */
export const readSharedCatalogFile = () => compileSharedCatalog(JSON.parse(readFileSync(`public/${sharedCatalogPath}`, 'utf8')));
