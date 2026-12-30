import { expressLibraryPage, isPostApprovalPage, type LibraryApplication } from '../../../../domain/libraryProjectState';
import type { FormTemplate } from '../../../../config/template/resolveTemplate';
import type { LibraryCatalog } from '../../../../services/libraryCatalogService';
import type { EffectiveSite } from '../../../../domain/effectiveSite';
import { resolveHomePresentation } from '../../../../config/homepagePresentation';
import type { HomePageVariant } from '../../../../config/clients/types';
import type { RatePresentationPolicy } from '../../../../domain/ratePresentation';
import { freshStartSource } from '../../../../domain/freshStartCatalog';

export const libraryLayouts = ['multi', 'single', 'express'] as const satisfies readonly FormTemplate[];
export const approvalPageScope = { projectState: 'All', libraryTemplate: 'express' };
export const libraryPageDefaults = freshStartSource().pageDefaults.pages;

export function approvalPage(page: string) {
  return expressLibraryPage(page, { state: 'All', template: 'express' });
}

export function sharedPageLink(page: string) {
  return { q: page, projectState: 'All', libraryTemplate: 'all' };
}

export function approvalPageLink(page: string) {
  return { q: approvalPage(page)!.id, table: 'express-records', ...approvalPageScope };
}

export function pageApplications(page: string, routedHomeQuote = false): LibraryApplication[] {
  if (isPostApprovalPage(page)) return [
    { state: 'Current', templates: ['multi', 'single'] },
    { state: 'Future', templates: ['express'], postApproval: true },
  ];
  return [{ state: 'Current', templates: routedHomeQuote ? ['multi', 'express'] : [...libraryLayouts] }];
}

/** Resolve the configured Home placement using the same policy and layout as Home. */
export function routedHomeQuote(catalog: LibraryCatalog, site?: EffectiveSite) {
  if (!site) return true;
  const key = catalog.data.configurationDefinitions.find(row => row.definition.path?.join('.') === 'features.homePageVariant')?.key;
  const configured = site.configuration.configurations.find(row => row.key === key)?.value as HomePageVariant | undefined;
  const variant = resolveHomePresentation(configured ?? 'default', site.configuration.ratePresentationPolicies[0]?.value as RatePresentationPolicy | undefined);
  return variant === 'default' || variant === 'quoteFirst';
}
