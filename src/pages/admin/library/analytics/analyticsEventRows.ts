import { analyticsEventFamily } from "../../../../analytics/trackingRows";
import { resolveIntakeFormFlow } from "../../../../config/formFlow";
import { getFieldPlacements, getSiteFieldInventory } from "../../../../config/fields/inspectionInventory";
import { expressIntakeRedirect } from "../../../../config/template/express";
import type { FormTemplate } from "../../../../config/template/resolveTemplate";
import { analyticsTagId, type AnalyticsTag } from "../../../../domain/analytics";
import { applicablePrototypePages } from "../../../../domain/buildReviewPages";
import { flowStages } from "../../../../domain/flowStages.mjs";
import type { FlowId } from "../../../../domain/flows";
import { resolveCompiledPrototypeLibrary, type PrototypeLibrary } from "../../../../domain/prototypeLibrary";
import { compileLibraryCatalog, type LibraryCatalog } from "../../../../services/libraryCatalogService";
import type { PageId } from "../../../../types";
import { libraryLayouts } from "../pages/pageLibraryPaths";
import { renderedControlRows } from "../fields/renderedControlRows";
import { storedFlowRows } from "../flows/storedFlows";

type FlowPlacement = { flow: FlowId | "express"; stage?: string; label: string };
type SiteLayouts = { site: string; templates: FormTemplate[] };
type EventPlacement = {
  tag: AnalyticsTag;
  sharedTag?: AnalyticsTag;
  page: string;
  flow?: FlowPlacement;
  relatedFlow?: FlowPlacement;
  scopes: SiteLayouts[];
  afterApproval: boolean;
};

const quoteEvent = (tag: AnalyticsTag) =>
  tag.pageId === "home" && (tag.elementKey === "quote-calculator" || tag.elementKey.startsWith("quote-"));

function flowPlacements(catalog: LibraryCatalog) {
  const pages = new Map<string, FlowPlacement>();
  const flows = storedFlowRows(catalog, "all");
  for (const id of ["consumer", "advisor", "resume"] as const) {
    const row = flows.find(row => row.definition.id === id);
    if (!row) continue;
    const { definition, stageContent } = row;
    const stages = flowStages(definition, stageContent);
    for (const node of definition.nodes) {
      const nodePages = node.pageId ? [node.pageId] : node.pageGroupId
        ? row.pages.filter(page => page.definition.groupId === node.pageGroupId).map(page => page.key) : [];
      const stage = stages.find(stage => stage.nodes.some(item => item.id === node.id));
      for (const page of nodePages) {
        if (id === "advisor" && page.startsWith("advisor-") || !pages.has(page)) {
          pages.set(page, { flow: id, stage: stage?.id, label: stage?.label ?? definition.title });
        }
      }
    }
  }
  const resume = flows.find(row => row.definition.id === "resume");
  const resumePages = new Set(resume?.definition.nodes.flatMap(node => node.pageId ? [node.pageId] : []));
  const resumeFlow = resume && { flow: "resume", label: resume.definition.title } as const;
  if (resumeFlow) for (const page of resumePages) {
    if (page.startsWith("resume")) pages.set(page, resumeFlow);
  }
  return { pages, resumePages, resumeFlow };
}

function effectiveEventIds(library: PrototypeLibrary, template: FormTemplate, tags: readonly AnalyticsTag[]) {
  const pages = new Set<string>(applicablePrototypePages(library).map(page => page.key));
  const intake = resolveIntakeFormFlow(template, library.pages).filter(page => pages.has(page));
  const reviewIndex = intake.indexOf("review");
  const fieldIds = new Set(getSiteFieldInventory(library.site.siteKey, library, template).flatMap(row =>
    getFieldPlacements(row).flatMap(({ pageId }) => [
      analyticsTagId(pageId, "field", row.field.id), analyticsTagId(pageId, "toggle", row.field.id),
    ])));
  const controls = new Set(renderedControlRows([library], template).flatMap(row => row.fallbackId ? [row.id, row.fallbackId] : [row.id]));
  return tags.filter(tag => {
    if (tag.pageId !== "app-shell" && !pages.has(tag.pageId)) return false;
    if (tag.kind === "field" || tag.kind === "toggle") return fieldIds.has(tag.id);
    if (tag.kind === "page") return true;
    if (tag.kind === "navigation" && tag.elementKey === "next") return true;
    if (tag.kind === "navigation" && tag.elementKey === "back") {
      const index = intake.indexOf(tag.pageId as PageId);
      return index > 0 && (reviewIndex === -1 || index <= reviewIndex);
    }
    return controls.has(tag.id);
  });
}

/** Join global event identities to derived Site and layout placements. */
export function analyticsEventRows(savedCatalog: LibraryCatalog, site: string) {
  const catalog = compileLibraryCatalog(savedCatalog, site);
  const tags = catalog.analyticsTags;
  const definitions = new Map(tags.map(tag => [tag.id, tag]));
  const layoutsByTag = new Map<string, Map<string, FormTemplate[]>>();
  for (const record of catalog.data.sites.filter(record => site === "all" || record.key === site)) {
    const library = resolveCompiledPrototypeLibrary(catalog.data, record.key, catalog.revision);
    for (const layout of libraryLayouts) {
      for (const tag of effectiveEventIds(library, layout, tags)) {
        const placements = layoutsByTag.get(tag.id) ?? new Map();
        const layouts = placements.get(record.key) ?? [];
        layouts.push(layout);
        placements.set(record.key, layouts);
        layoutsByTag.set(tag.id, placements);
      }
    }
  }
  const pageNames = new Map(catalog.data.pages.map(page => [page.key, page.definition.displayName ?? page.key]));
  const flows = flowPlacements(catalog);
  const rows = new Map<string, { id: string; name: string; kind: AnalyticsTag["kind"]; placements: EventPlacement[] }>();
  for (const tag of tags) {
    const scopes = Array.from(layoutsByTag.get(tag.id) ?? [], ([site, templates]) => ({ site, templates }));
    if (site !== "all" && !scopes.length) continue;
    const baseKey = tag.elementKey.split(":")[0];
    const sharedTag = baseKey !== tag.elementKey ? definitions.get(analyticsTagId(tag.pageId, tag.kind, baseKey)) : undefined;
    const id = analyticsEventFamily(sharedTag ?? tag);
    const page = pageNames.get(tag.pageId) ?? (tag.pageId === "app-shell" ? "Application shell" : tag.pageId);
    const group = rows.get(id) ?? { id, name: tag.kind === "page" ? `${page} page` : (sharedTag ?? tag).label, kind: tag.kind, placements: [] };
    const afterApproval = !!expressIntakeRedirect(tag.pageId as PageId);
    const flow = quoteEvent(tag) ? { flow: "quote", label: "Home Quote" } as const :
      tag.pageId === "eligibility" && /^(?:dismiss-)?(?:member-verification|verification-)/.test(tag.elementKey)
        ? { flow: "tpaVerification", label: "TPA verification" } as const : flows.pages.get(tag.pageId);
    const relatedFlow = flow?.flow !== "resume" && flows.resumePages.has(tag.pageId as PageId) ? flows.resumeFlow : undefined;
    group.placements.push({ tag, sharedTag, page, flow, relatedFlow, scopes, afterApproval });
    rows.set(id, group);
  }
  return [...rows.values()];
}
