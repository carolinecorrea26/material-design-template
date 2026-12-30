import type { AnalyticsElementKind } from "../../../../domain/analytics";
import { applicablePrototypePages } from "../../../../domain/buildReviewPages";
import { resolveCompiledPrototypeLibrary } from "../../../../domain/prototypeLibrary";
import { compileLibraryCatalog, type LibraryCatalog } from "../../../../services/libraryCatalogService";
import { renderedControlRows } from "../fields/renderedControlRows";

type Location = { page?: string; area?: string; detail?: string };
type Placement = Location & { id: string; fallbackId?: string; componentKey: string; label: string; kind: AnalyticsElementKind | "checkbox" };
type ComponentGroup = {
  label: string;
  labels: Set<string>;
  kind: Placement["kind"];
  appearances: Map<string, Location>;
  placements: Set<string>;
  tags: Map<string, Map<string, string>>;
};

function locationLabel({ page, area, detail }: Location) {
  return [page === undefined ? undefined : `${page} page`, area, detail].filter(Boolean).join(" · ");
}

function sharedAppearance(locations: Location[]) {
  if (locations.length < 2) return undefined;
  const [{ page, area }] = locations;
  if (area && locations.every(location => location.area === area && location.page === page && location.detail)) {
    return { area: locationLabel({ page, area }), items: locations.map(location => location.detail!), unit: "locations" };
  }
  if (area && locations.every(location => location.area === area && location.page && !location.detail)) {
    return { area: area.charAt(0).toUpperCase() + area.slice(1), items: locations.map(location => location.page!), unit: "pages" };
  }
  return undefined;
}

export function analyticsLibraryRows(savedCatalog: LibraryCatalog, siteKey: string) {
  const catalog = compileLibraryCatalog(savedCatalog, siteKey);
  const libraries = catalog.data.sites
    .filter(site => siteKey === "all" || site.key === siteKey)
    .map(site => resolveCompiledPrototypeLibrary(catalog.data, site.key, catalog.revision));
  const pages = new Map(libraries.flatMap(library => applicablePrototypePages(library).map(page => [page.key, page.definition] as const)));
  const specifications = new Map(catalog.analyticsTags.map(tag => [tag.id, tag]));
  const pageComponents = catalog.analyticsTags.flatMap<Placement>(tag => {
    const page = pages.get(tag.pageId);
    if (!page) return [];
    const pageName = page.displayName ?? page.id;
    if (tag.kind === "page") {
      return [{ id: tag.id, componentKey: `page/${tag.pageId}`, label: pageName, kind: "page", area: page.path }];
    }
    if (tag.kind === "navigation" && (tag.elementKey === "next" || tag.elementKey === "back")) {
      const area = tag.elementKey === "back" ? "page header" : "form actions";
      return [{ id: tag.id, componentKey: `page-navigation/${tag.elementKey}`, label: tag.label, kind: "button", page: pageName, area }];
    }
    return [];
  });
  const controls = renderedControlRows(libraries);
  const groups = new Map<string, ComponentGroup>();

  for (const { id, fallbackId, componentKey, label, kind, page, area, detail } of [...pageComponents, ...controls]) {
    const location = { page, area, detail };
    const surface = locationLabel(location);
    if (!surface) continue;
    const group: ComponentGroup = groups.get(componentKey) ?? { label, labels: new Set(), kind, appearances: new Map(), placements: new Set(), tags: new Map() };
    const placement = JSON.stringify([id, surface]);
    group.labels.add(label);
    group.appearances.set(surface, location);
    group.placements.add(placement);
    const specification = specifications.get(id);
    const fallback = fallbackId ? specifications.get(fallbackId) : undefined;
    const vendors = [
      ["Adobe Analytics", specification?.adobe.mapping ?? fallback?.adobe.mapping],
      ["Contentsquare", specification?.contentsquare.mapping ?? fallback?.contentsquare.mapping],
    ];
    for (const [vendor, mapping] of vendors) {
      if (!mapping) continue;
      const tag = `${vendor} · ${mapping}`;
      const appearances = group.tags.get(tag) ?? new Map<string, string>();
      appearances.set(placement, surface);
      group.tags.set(tag, appearances);
    }
    groups.set(componentKey, group);
  }

  return [...groups].map(([key, { label, labels, kind, appearances, placements, tags }]) => ({
    key,
    label,
    searchLabels: [...labels].join("\n"),
    type: kind.charAt(0).toUpperCase() + kind.slice(1),
    appearances: [...appearances.keys()],
    sharedAppearance: sharedAppearance([...appearances.values()]),
    tracking: [...tags].map(([tag, taggedAppearances]) =>
      taggedAppearances.size === placements.size ? tag : `${tag} (${[...new Set(taggedAppearances.values())].join(", ")})`),
  }));
}
