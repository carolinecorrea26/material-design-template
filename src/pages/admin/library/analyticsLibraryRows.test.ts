import { componentDisplayName } from '../../../domain/componentDisplayNames';
import { expect, it, vi } from "vitest";
import * as prototype from "../../../domain/prototypeLibrary";
import { readFileSync } from 'node:fs';
import { projectLibraryCatalog, projectLibrarySites, type LibraryCatalog } from '../../../services/libraryCatalogService';
import { effectiveAnalyticsControls } from '../../../analytics/controlRequirements';
vi.mock('../../../../requirements/parked/sites/amagi/products.json', async original => {
  const module = await original<{ default: { catalog: { configurationValues: Array<{ value: unknown }> } } }>();
  const document = structuredClone(module.default);
  for (const row of document.catalog.configurationValues) if (row.value && typeof row.value === 'object' && 'quoteToolEnabled' in row.value) row.value.quoteToolEnabled = false;
  return { default: document };
});
import { fieldSurfaceRows } from "./fieldSurfaceRows";
import { analyticsLibraryRows } from "./analyticsLibraryRows";
import { componentCatalog } from "../../../content/docs/components";

const authored = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')) as LibraryCatalog;
const catalog = projectLibraryCatalog({
  data: authored.data, revision: "stored-test",
  analyticsTags: authored.analyticsTags.filter(tag =>
    tag.source === 'component-definition' || tag.elementKey === "ama-physician-email" || tag.elementKey === "needs-annual-income" ||
    tag.kind === "page" && ["advisor-login", "advisor-send-confirmation"].includes(tag.pageId) ||
    tag.pageId === "membership" && tag.kind === "navigation"),
});

it("ignores superseded saved field labels and uses the same fresh definitions and surfaces as Fields", () => {
  const changed = structuredClone(catalog);
  const field = changed.data.fields.find(field => field.key === "ama-physician-email")!;
  field.definition.label = "Saved analytics field label";
  field.definition.multiline = true;
  const expected = fieldSurfaceRows(changed, "all").find(row => row.field.id === field.key)!;
  const row = analyticsLibraryRows(changed, "all").find(row => row.elementKey === field.key)!;
  expect(row.label).toBe(expected.field.label);
  expect(row.label).not.toBe("Saved analytics field label");
  expect(row.appearances).toEqual([expected.surface]);
  expect(row.components).toEqual([{ label: "Email", storyId: "forms-fieldrenderer--email" }]);
  expect(row.placements[0].id).toBe(catalog.analyticsTags.find(tag => tag.elementKey === field.key)!.id);
  expect(fieldSurfaceRows(catalog, "all").find(row => row.field.id === field.key)?.field.label).toBe(row.label);
});

it("uses readable Pages-library names for page events without changing stored tag identity", () => {
  const rows = analyticsLibraryRows(catalog, "all");
  expect(rows.find(row => row.kind === "page" && row.pageId === "advisor-login")?.label).toBe("Advisor Login");
  expect(rows.find(row => row.kind === "page" && row.pageId === "advisor-send-confirmation")?.label).toBe("Advisor Send Confirmation");
  for (const row of rows.filter(row => row.kind === "page")) {
    expect(row.id).toBe(catalog.analyticsTags.find(tag => tag.pageId === row.pageId && tag.kind === "page")!.id);
  }
});

it("uses drawer ownership from Fields while retaining all entry-point tracking contexts", () => {
  const row = analyticsLibraryRows(catalog, "all").find(row => row.elementKey === "needs-annual-income")!;
  expect(row.appearances).toEqual(["Needs calculator drawer"]);
  expect(row.placements.length).toBeGreaterThan(1);
  expect(row.placementMissing).toBe(false);
});

it("links stored components and flags unmatched saved field specifications", () => {
  const rows = analyticsLibraryRows(catalog, "all");
  const cart = componentCatalog.find(component => component.name === "CoverageCart")!;
  expect(rows.find(row => row.elementKey === "confirm-remove-coverage")?.components).toEqual([{ label: componentDisplayName(cart), storyId: cart.storyId }]);
  const confirmation = componentCatalog.find(component => component.name === "ConfirmationDialog")!;
  expect(rows.find(row => row.id === "portal.v1/coverage/modal/remove-coverage")?.components).toEqual([
    { label: componentDisplayName(confirmation), storyId: confirmation.storyId },
  ]);
  expect(rows.find(row => row.elementKey === "new-application")).toBeUndefined();
  const missing = structuredClone(catalog);
  const tag = missing.analyticsTags.find(tag => tag.elementKey === "ama-physician-email")!;
  tag.elementKey = "not-a-stored-field";
  expect(analyticsLibraryRows(missing, "all").find(row => row.id === tag.id)?.placementMissing).toBe(true);
});

it("keeps selected Site scope and all stored event specifications intact", () => {
  const rows = analyticsLibraryRows(catalog, "ama", true);
  expect(rows.every(row => row.placements.every(tag => tag.sites.includes("ama")))).toBe(true);
  for (const row of rows) {
    const saved = catalog.analyticsTags.find(tag => tag.id === row.id)!;
    expect(row.events).toEqual(saved.events);
    expect(row.trigger).toBe(saved.trigger);
    expect(row.status).toBe(saved.status);
  }
});

it("reads Fields and Analytics from the scoped catalog without creating a prototype", () => {
  const build = vi.spyOn(prototype, "resolveCompiledPrototypeLibrary").mockImplementation(() => {
    throw new Error("The Library should inspect the requirements directly");
  });
  try {
    const scoped = projectLibraryCatalog(catalog, ["amagi"]);
    expect(fieldSurfaceRows(scoped, "amagi").some(row => row.field.id === "ama-physician-email")).toBe(true);
    const tags = analyticsLibraryRows(scoped, "amagi");
    expect(tags.length).toBeGreaterThan(0);
    expect(tags.some(row => row.elementKey.startsWith("quote-"))).toBe(false);
    expect(fieldSurfaceRows(scoped, "asce")).toEqual([]);
    expect(analyticsLibraryRows(scoped, "asce")).toEqual([]);
    expect(build).not.toHaveBeenCalled();
  } finally {
    build.mockRestore();
  }
});

it("lists verification requirements without sample questions", () => {
  const fields = fieldSurfaceRows(catalog, "asce");
  expect(fields.some(row => row.field.id === "verification-method")).toBe(true);
  expect(fields.some(row => row.field.id === "sq-1")).toBe(false);
  const rows = analyticsLibraryRows({ ...catalog, analyticsTags: [
    ...catalog.analyticsTags,
    authored.analyticsTags.find(tag => tag.elementKey === "sq-1")!,
  ] }, "asce");
  expect(rows.some(row => row.elementKey === "sq-1")).toBe(false);
  expect(rows.find(row => row.elementKey === "resend-code")?.placements[0].condition).toBe("Resume code resend available");
});

it("resolves actual navigation components for current and older stored specifications", () => {
  const scoped = projectLibraryCatalog(catalog, ["ama"]);
  for (const legacy of [false, true]) {
    const stored = structuredClone(scoped);
    if (legacy) for (const tag of stored.analyticsTags.filter(tag => tag.kind === "navigation")) tag.sourceFile = "src/config/pages.ts";
    const rows = analyticsLibraryRows(stored, "ama");
    expect(rows.find(row => row.elementKey === "next")?.components).toEqual([{ label: componentDisplayName({ name: "PageNav" }), storyId: "navigation-pagenav--default" }]);
    expect(rows.find(row => row.elementKey === "back")?.components).toEqual([{ label: componentDisplayName({ name: "PageTitle" }), storyId: "layout-pagetitle--with-back-button" }]);
    const unknown = stored.analyticsTags.find(tag => tag.elementKey === "back")!;
    unknown.elementKey = "unknown-navigation";
    unknown.sourceFile = "src/config/pages.ts";
    expect(analyticsLibraryRows(stored, "ama").find(row => row.elementKey === "unknown-navigation")).toBeUndefined();
  }
}, 30000);


it("lists authored menu controls and respects the Site's assistant configuration and help topics", () => {
  const rows = analyticsLibraryRows(catalog, "ama");
  const needs = rows.find(row => row.elementKey === "open-coverage-needs")!;
  expect(needs.label).toBe("Needs Calculator");
  expect(needs.appearances).toEqual(["Application menu · Application Tools"]);
  expect(rows.some(row => row.label === "Open page help" || row.label === "Open Coverage needs calculator")).toBe(false);
  expect(rows.some(row => row.appearances.includes("Shared site layout"))).toBe(false);
  expect(rows.some(row => row.pageId !== 'app-shell' && row.elementKey.startsWith('help-'))).toBe(false);
  const [site] = projectLibrarySites(catalog, 'ama');
  const enabled = { ...site, client: { ...site.client, features: { ...site.client.features, virtualAssistantEnabled: true } } };
  const controls = effectiveAnalyticsControls(catalog.analyticsTags, enabled);
  const membership = controls.filter(tag => tag.pageId === 'membership' && tag.kind === 'button' && tag.elementKey.startsWith('help-'));
  expect(membership.map(tag => tag.label).sort()).toEqual(['How does applying work?', 'What are my coverage options?']);
  expect(membership.every(tag => tag.sourceFile.endsWith('/PageHelpChips.tsx'))).toBe(true);
  expect(controls.some(tag => tag.pageId === 'coverage' && tag.elementKey.startsWith('help-'))).toBe(false);
});

it('lists repeated product actions once and leaves removed control requirements out', () => {
  const rows = analyticsLibraryRows(catalog, 'asce', true);
  const productActions = rows.filter(row => row.elementKey.startsWith('add-product') || row.elementKey.startsWith('product-brochure'));
  expect(productActions.map(row => row.elementKey).sort()).toEqual(['add-product', 'product-brochure']);
  expect(rows.find(row => row.elementKey === 'cart')?.events).toEqual(['open', 'close']);
  expect(rows.some(row => row.elementKey === 'dismiss-cart')).toBe(false);
  expect(analyticsLibraryRows({ ...catalog, analyticsTags: catalog.analyticsTags.filter(tag => tag.elementKey !== 'open-coverage-needs') }, 'asce')
    .some(row => row.elementKey === 'open-coverage-needs')).toBe(false);
});

it('keeps the same Apply event in the inline quote and drawer', () => {
  const [site] = projectLibrarySites(catalog, 'asce');
  const quoteControls = (homePageVariant: 'default' | 'quoteFirst') => {
    const variant = { ...site, client: { ...site.client, features: { ...site.client.features, homePageVariant } } };
    return effectiveAnalyticsControls(catalog.analyticsTags, variant).filter(tag => tag.elementKey.startsWith('quote-'));
  };
  const drawer = quoteControls('default');
  const inline = quoteControls('quoteFirst');
  expect(drawer.map(tag => tag.elementKey).sort()).toEqual(['quote-apply', 'quote-calculator', 'quote-get-estimates']);
  expect(inline.map(tag => tag.elementKey).sort()).toEqual(['quote-apply', 'quote-continue']);
  expect(inline.find(tag => tag.elementKey === 'quote-apply')?.id).toBe(drawer.find(tag => tag.elementKey === 'quote-apply')?.id);
});

it('lists the payment download only for Sites that can collect payment', () => {
  const asce = analyticsLibraryRows(catalog, 'asce');
  expect(asce.find(row => row.elementKey === 'download-payment')?.condition).toBe('Receipt displayed with saved payment method and frequency');
  expect(asce.some(row => row.pageId === 'review' && row.elementKey === 'download-application')).toBe(false);
  expect(asce.find(row => row.pageId === 'review' && row.elementKey === 'print')?.components).toEqual([{ label: componentDisplayName({ name: 'PrintAction' }), storyId: 'content-print-action--disclosure' }]);
  const csea = analyticsLibraryRows(catalog, 'csea');
  expect(csea.some(row => row.pageId === 'receipt' && row.elementKey === 'download-application')).toBe(true);
  expect(csea.some(row => row.elementKey === 'download-payment')).toBe(false);
});

it("uses effective contact values and omits controls disabled in the Site source", () => {
  const rows = analyticsLibraryRows(catalog, "amagi");
  expect(rows.some(row => row.elementKey.startsWith("quote-"))).toBe(false);
  expect(rows.some(row => row.elementKey === 'menu-support-phone')).toBe(true);
  expect(rows.filter(row => row.elementKey.startsWith("menu-support-")).every(row => row.appearances[0] === "Application menu · Contact Us")).toBe(true);
  expect(rows.filter(row => row.elementKey.startsWith("footer-support-")).every(row => row.appearances[0] === "Footer · contact information")).toBe(true);
});
