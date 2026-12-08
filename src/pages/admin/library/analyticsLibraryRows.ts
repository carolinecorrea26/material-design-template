import { effectiveAnalyticsTags } from '../../../analytics/effectiveTags';
import { effectiveAnalyticsControls } from '../../../analytics/controlRequirements';
import { compileLibraryCatalog, projectLibrarySites, type LibraryCatalog } from "../../../services/libraryCatalogService";
import { getFieldStorybookReference, type FieldStorybookReference } from "../../../content/docs/fieldStorybook";
import { getAnalyticsTrackingRows, type AnalyticsTrackingRow } from "../../../analytics/trackingRows";
import { pageDisplayNames } from '../../../domain/pageCatalog';
import { componentDisplayName } from '../../../domain/componentDisplayNames';
import type { AnalyticsTag } from "../../../domain/analytics";
import { compiledFieldSurfaceRows, libraryFixtureFieldIds, type FieldSurfaceRow } from "./fieldSurfaceRows";

export type AnalyticsLibraryRow = AnalyticsTrackingRow & {
  components: FieldStorybookReference[];
  appearances: string[];
  appearancePages: ReadonlyMap<string, Set<string>>;
  placementMissing: boolean;
};

/** Analytics specifications stay stored and authoritative. Field labels, control
 * variants and section/tool ownership come from the same saved catalog as Fields.
 * Component links only use references present in the Storybook component catalog. */
export function analyticsLibraryRows(catalog: LibraryCatalog, siteKey: string, individual = false): AnalyticsLibraryRow[] {
  catalog = compileLibraryCatalog(catalog, siteKey);
  const pageNames = pageDisplayNames(catalog.data);
  const sites = projectLibrarySites(catalog, siteKey);
  const fields = compiledFieldSurfaceRows(catalog, siteKey, sites);
  const index = new Map<string, FieldSurfaceRow[]>();
  for (const field of fields) for (const page of field.pages) {
    const key = `${page}:${field.field.id}`;
    index.set(key, [...(index.get(key) ?? []), field]);
  }
  const fieldMatches = (tag: AnalyticsTag) => index.get(`${tag.pageId}:${tag.elementKey}`) ?? [];
  const isField = (tag: AnalyticsTag) => tag.kind === "field" || tag.kind === "toggle";
  const fixtureFields = libraryFixtureFieldIds(catalog.data);
  const specifications = catalog.analyticsTags.filter(tag => !fixtureFields.has(tag.elementKey));
  const fieldAndPageSpecifications = specifications.filter(tag => tag.source !== 'component-definition'
    && (tag.kind !== 'navigation' || ['next', 'back'].includes(tag.elementKey)));
  const controlSpecifications = specifications.filter(tag => tag.source === 'component-definition');
  const storedTagsById = new Map<string, AnalyticsTag>();
  for (const requirements of sites) for (const tag of [...effectiveAnalyticsTags(fieldAndPageSpecifications, requirements), ...effectiveAnalyticsControls(controlSpecifications, requirements)]) {
    const key = JSON.stringify([tag.id, tag.label]);
    const previous = storedTagsById.get(key);
    if (previous) previous.sites.push(requirements.site.siteKey);
    else storedTagsById.set(key, tag);
  }
  const tags = [...storedTagsById.values()].map(tag => {
    if (tag.kind === "page" && pageNames.has(tag.pageId)) {
      return { ...tag, label: pageNames.get(tag.pageId)! };
    }
    const matches = isField(tag) ? fieldMatches(tag) : [];
    const labels = [...new Set(matches.map(field => field.field.label))];
    return labels.length === 1 ? { ...tag, label: labels[0] } : { ...tag };
  });
  return getAnalyticsTrackingRows(tags, individual).map(row => {
    const appearancePages = new Map<string, Set<string>>();
    const addAppearance = (label: string, pageKey: string) => {
      const pages = appearancePages.get(label) ?? new Set<string>();
      if (pageNames.has(pageKey)) pages.add(pageKey);
      appearancePages.set(label, pages);
    };
    const components = new Map<string, FieldStorybookReference>();
    let placementMissing = false;
    for (const tag of row.placements) {
      if (isField(tag)) {
        const matches = fieldMatches(tag);
        if (!matches.length) placementMissing = true;
        for (const match of matches) {
          addAppearance(match.surface, tag.pageId);
          const story = getFieldStorybookReference(match.field);
          if (story) components.set(story.storyId, story);
        }
      } else {
        const page = pageNames.get(tag.pageId);
        if (tag.surface) addAppearance(page ? `${page} page · ${tag.surface}` : tag.surface, tag.pageId);
        else if (page) addAppearance(`${page} page${tag.kind === "navigation" ? tag.elementKey === "back" ? " · page header" : " · form actions" : ""}`, tag.pageId);
        else placementMissing = true;
        // Older saved navigation specifications reference the page registry.
        // Resolve these two reviewed controls to their actual renderer without
        // treating arbitrary navigation tags as PageNav / PageTitle controls.
        const legacyNavigation = tag.source === "prototype-definition" && tag.sourceFile === "src/config/pages.ts" && tag.kind === "navigation";
        const sourceFile = legacyNavigation && tag.elementKey === "next" ? "src/components/navigation/PageNav.tsx"
          : legacyNavigation && tag.elementKey === "back" ? "src/components/layout/PageTitle.tsx" : tag.sourceFile;
        const component = catalog.data.components.find(({ definition }) => tag.component ? definition.name === tag.component : definition.source === sourceFile)?.definition;
        if (component) {
          const storyId = tag.kind === "navigation" && tag.elementKey === "back" && component.name === "PageTitle" ? "layout-pagetitle--with-back-button" : component.storyId;
          components.set(storyId, { label: componentDisplayName(component), storyId });
        }
      }
    }
    return { ...row, appearances: [...appearancePages.keys()], appearancePages, components: [...components.values()], placementMissing };
  });
}
