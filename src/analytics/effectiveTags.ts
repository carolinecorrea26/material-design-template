import { applicableSitePages } from '../domain/buildReviewPages';
import { getFieldPlacements, getSiteFieldInventory } from '../config/fields/inspectionInventory';
import { analyticsTagId, type AnalyticsTag } from '../domain/analytics';
import { getPrototypeLibrary, type PrototypeLibrary } from '../domain/prototypeLibrary';
import type { SiteRequirements } from '../domain/siteRequirements';

/** Event definitions come from the catalog. Applicability comes from effective placements. */
export function effectiveAnalyticsTags(tags: readonly AnalyticsTag[], library: SiteRequirements): AnalyticsTag[] {
  const pages = new Set<string>(applicableSitePages(library).map(page => page.key));
  const fieldTags = new Set(getSiteFieldInventory(library.site.siteKey, library).flatMap(row =>
    getFieldPlacements(row).flatMap(({ pageId }) => [
      analyticsTagId(pageId, 'field', row.field.id),
      analyticsTagId(pageId, 'toggle', row.field.id),
    ])));
  return tags.filter(tag => pages.has(tag.pageId)
    && (tag.kind === 'page' || tag.kind === 'navigation' || fieldTags.has(tag.id)))
    .map(tag => ({ ...tag, sites: [library.site.siteKey] }));
}

const installed = new WeakMap<PrototypeLibrary, AnalyticsTag[]>();

export function installAnalyticsSpecifications(library: PrototypeLibrary, tags: readonly AnalyticsTag[]) {
  installed.set(library, effectiveAnalyticsTags(tags, library));
}

export function installedAnalyticsTags(siteKey: string) {
  const library = getPrototypeLibrary(siteKey);
  return library ? installed.get(library) ?? [] : [];
}
