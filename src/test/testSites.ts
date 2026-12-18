import application from '../../requirements/test-sites/demo/application.json';
import fields from '../../requirements/test-sites/demo/fields.json';
import identity from '../../requirements/test-sites/demo/identity.json';
import products from '../../requirements/test-sites/demo/products.json';
import { freshStartSource } from '../domain/freshStartCatalog';
import type { RequirementCatalogSource } from '../domain/requirementCatalog.mjs';
import type { DatabaseSchema } from '../persistence/types';

// Test infrastructure only. Test-only Sites use the shared template and the
// same compiler as enrolled Sites, but are never enrolled or written to the
// deployment bundle. Their Association and TPA identities exist only here.
export const testSiteKeys = ['demo'] as const;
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
