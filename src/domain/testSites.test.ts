import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { freshStartSource } from './freshStartCatalog';
import { resolvePrototypeLibrary } from './prototypeLibrary';
import { testSiteKeys, testSiteSource, withTestSiteIdentities } from '../test/testSites';
import type { LibraryCatalog } from '../services/libraryCatalogService';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

const catalog = readSharedCatalogFile() as LibraryCatalog;
const identityFields = ['id', 'key', 'siteKey', 'siteId', 'hostingAssociationKey', 'hostingAssociationId', 'associationId', 'organizationKey'];
const testIdentity = new RegExp(`^(?:client:|site:|association-context\\.|tpa-)?(?:${testSiteKeys.join('|')})(?:[.:]|--|$)`);

it('keeps test-only Sites out of enrollment and the deployment bundle', () => {
  for (const key of testSiteKeys) expect(Object.keys(freshStartSource().fields.sites)).not.toContain(key);
  const leaked = Object.entries(catalog.data).flatMap(([table, rows]) => (rows as unknown as Record<string, unknown>[])
    .filter(row => identityFields.some(field => typeof row[field] === 'string' && testIdentity.test(row[field] as string)))
    .map(row => `${table}/${String(row.key ?? row.id)}`));
  expect(leaked).toEqual([]);
});

it('compiles the test-only Demo Site from the global template through the shared compiler', () => {
  const library = resolvePrototypeLibrary(withTestSiteIdentities(catalog.data), 'demo', 'test-site', testSiteSource());
  expect(library.site).toMatchObject({ siteKey: 'demo', hostingAssociationKey: 'demo', products: [] });
  expect(library.site.configuration.branding.find(entry => entry.key === 'acronym')?.value).toBe('DEMO');
  // Demo authors no products or configuration assignments: it resolves only the
  // global definitions an enrolled Site also resolves, from global defaults.
  const enrolled = resolvePrototypeLibrary(catalog.data, 'asce', 'test-site').site.configuration.configurations;
  const keys = (entries: typeof enrolled) => entries.map(entry => entry.key).sort();
  expect(keys(enrolled)).toEqual(expect.arrayContaining(keys(library.site.configuration.configurations)));
  const authored = library.site.configuration.configurations.filter(entry => entry.provenance.some(row => row.table === 'configurationValues' && row.key.startsWith('site:demo')));
  expect(authored).toEqual([]);
});
