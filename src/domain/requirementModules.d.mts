import type { RequirementCatalogSource } from './requirementCatalog.mjs';

export function mergeInventory<T>(documents: Record<string, unknown>): Record<string, T>;
export function assembleInventory(documents: Record<string, unknown>, table: 'components'): RequirementCatalogSource['components'];
export function assembleInventory(documents: Record<string, unknown>, table: 'analyticsTags'): import('./analytics').AnalyticsTag[];
export function assembleFields(documents: Record<string, unknown>): {
  fieldIds: { fields: Array<{ id: string }> };
  fieldDetails: { fields: Array<{ id: string }> };
  fieldSources: Record<string, string>;
};
export function assembleContentInventory(documents: Record<string, unknown>): RequirementCatalogSource['contentInventory'];
export function assembleContentBindings(documents: Record<string, unknown>): Pick<RequirementCatalogSource, 'contentBindings' | 'contentBindingSources'>;

export function assembleRequirementModules(documents: Record<string, unknown>): Pick<RequirementCatalogSource,
  'application' | 'products' | 'decisions' | 'siteApplication' | 'siteProducts' | 'siteDecisions'>;
export function recordSource(document: object, table: string, record: object, resolved?: object): string | undefined;
