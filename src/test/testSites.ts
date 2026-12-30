import application from '../../requirements/test-sites/demo/overview/application.json';
import fields from '../../requirements/test-sites/demo/fields/overrides.json';
import identity from '../../requirements/test-sites/demo/overview/identity.json';
import products from '../../requirements/test-sites/demo/coverage/products.json';
import { freshStartSource } from '../domain/freshStartCatalog';
import type { RequirementCatalogSource } from '../domain/requirementCatalog.mjs';
import type { DatabaseSchema } from '../persistence/types';

// Test infrastructure only. Test-only Sites use the shared template and the
// same compiler as enrolled Sites, but are never enrolled or written to the
// deployment bundle. Their Association and TPA identities exist only here.
export const testSiteKeys = ['demo'] as const;

/** Synthetic inheritance cases supply their own identity and choose which
 * assignments to copy independently. */
export function enrollExampleSite(source: RequirementCatalogSource) {
  const identity = source.siteApplication.asce.records.sites[0];
  source.siteApplication.example = {
    site: 'example',
    records: { sites: [{ ...identity, key: 'example', id: 'example' }] },
  };
}
const identityTables = ['associationEntities', 'organizations', 'organizationProfiles', 'siteAssociationContexts'] as const;

/** Requirements source with the test-only Sites' authored assignments added. */
export function testSiteSource(source: RequirementCatalogSource = freshStartSource()): RequirementCatalogSource {
  const result = structuredClone(source);
  result.fields.sites.demo = structuredClone(fields);
  result.fields.sitePages = { ...result.fields.sitePages, demo: {} };
  result.siteProducts.demo = structuredClone(products) as RequirementCatalogSource['siteProducts'][string];
  result.siteApplication.demo = structuredClone(application) as RequirementCatalogSource['siteApplication'][string];
  return result;
}

/** Catalog data with the test-only Sites' Association and TPA identities added. */
export function withTestSiteIdentities<T extends Pick<DatabaseSchema, typeof identityTables[number]>>(data: T): T {
  return { ...data, ...Object.fromEntries(identityTables.map(table => [table, [...data[table], ...structuredClone(identity[table])]])) };
}
