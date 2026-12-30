import { expect, it, vi } from "vitest";
import { analyticsTagId } from "../../../../domain/analytics";
import { projectLibraryCatalog, type LibraryCatalog } from "../../../../services/libraryCatalogService";
import { analyticsLibraryRows } from "./analyticsLibraryRows";
import { analyticsEventRows } from "./analyticsEventRows";
import { resolveCompiledPrototypeLibrary } from "../../../../domain/prototypeLibrary";
import { renderedControlRows } from "../fields/renderedControlRows";
import { readSharedCatalogFile } from '../../../../test/sharedCatalogFile';

vi.mock("../../../../../requirements/sites/ama-gi/coverage/products/settings.json", async original => {
  const module = await original<{ default: { configurationValues: Array<{ value: unknown }> } }>();
  const document = structuredClone(module.default);
  for (const row of document.configurationValues) if (row.value && typeof row.value === "object" && "quoteToolEnabled" in row.value) row.value.quoteToolEnabled = false;
  return { default: document };
});

const catalog = projectLibraryCatalog(readSharedCatalogFile() as LibraryCatalog);
type Row = ReturnType<typeof analyticsLibraryRows>[number];
const forComponent = (rows: Row[], label: string, type: string, appearance?: string) =>
  rows.find(row => row.label === label && row.type === type && (!appearance || row.appearances.includes(appearance)));

it("projects each event definition to routed, embedded, and Express approval placements", () => {
  const rows = analyticsEventRows(catalog, "asce");
  const tag = (page: string, kind: Parameters<typeof analyticsTagId>[1], key: string) =>
    rows.flatMap(row => row.placements).find(item => item.tag.id === analyticsTagId(page, kind, key));
  expect(tag("home", "button", "quote-get-estimates")).toMatchObject({
    tag: { status: "proposed" }, flow: { flow: "quote" }, scopes: [{ site: "asce", templates: ["multi", "express"] }],
  });
  expect(tag("eligibility", "field", "birth-date")).toMatchObject({
    tag: { status: "local-hook", adobe: { mapping: null }, contentsquare: { mapping: null } },
    scopes: [{ site: "asce", templates: ["multi", "single", "express"] }],
  });
  expect(tag("payment", "page", "page")).toMatchObject({
    afterApproval: true, scopes: [{ site: "asce", templates: ["multi", "single", "express"] }],
  });
  expect(tag("receipt", "button", "download-payment")?.scopes).toEqual([{ site: "asce", templates: ["multi", "single"] }]);
  expect(tag("eligibility", "button", "verification-next")?.flow?.flow).toBe("tpaVerification");
  expect(tag("advisor-login", "page", "page")).toMatchObject({ flow: { flow: "advisor" }, relatedFlow: { flow: "resume" } });
  expect(tag("membership", "navigation", "back")).toBeUndefined();
  expect(rows.filter(row => row.id === "page-navigation/next")).toHaveLength(1);
  expect(rows.flatMap(row => row.placements).some(item => item.tag.id === "portal.v1/home/tool/quote")).toBe(false);
  expect(analyticsEventRows(catalog, "ama-gi").flatMap(row => row.placements).some(item => item.flow?.flow === "quote")).toBe(false);
});

it("keeps one global row per event family across the enrolled Sites", () => {
  const rows = analyticsEventRows(catalog, "all");
  expect(new Set(rows.map(row => row.id)).size).toBe(rows.length);
  const sites = new Set(rows.flatMap(row => row.placements.flatMap(placement => placement.scopes.map(scope => scope.site))));
  expect([...sites].sort()).toEqual(catalog.data.sites.map(site => site.key).sort());
});

it("lists pages and rendered controls while excluding field and toggle mappings", () => {
  const saved = structuredClone(catalog);
  for (const tag of saved.analyticsTags) {
    if (tag.kind === "field" || tag.kind === "toggle") tag.adobe.mapping = "excluded-field-tag";
  }
  const rows = analyticsLibraryRows(saved, "all");
  expect(forComponent(rows, "Advisor Login", "Page")).toMatchObject({ appearances: ["/advisor-login"], tracking: [] });
  expect(forComponent(rows, "Needs Calculator", "Button")?.appearances).toEqual(["Application menu · Application Tools"]);
  expect(forComponent(rows, "Skip to main content", "Link")?.appearances).toEqual(["Top of page · skip link"]);
  expect(forComponent(rows, "How much coverage do I need?", "Drawer")?.appearances).toContain("Needs Calculator drawer");
  expect(rows.some(row => row.tracking.some(tag => tag.includes("excluded-field-tag")))).toBe(false);
  expect(rows.some(row => row.label === "Toggle monthly / annual rates" || row.type === "Field")).toBe(false);
  for (const label of ["Product brochure", "Select coverage category", "Beneficiary share shortcut", "View rate table",
    "Close modal", "Close drawer", "Close requested coverage", "Your requested coverage", "Menu support phone", "Header logo link"]) {
    expect(rows.filter(row => row.label === label), label).toHaveLength(1);
  }
  expect(forComponent(rows, "How does applying work?", "Drawer")?.appearances).toContain("How Applying Works drawer");
  expect(forComponent(rows, "How does applying work? (assistant)", "Drawer")?.appearances).toContain("Membership page · Virtual Application Assistant · topic");
  expect(forComponent(rows, "Close application assistant", "Button")?.appearances).toContain("Membership page · Virtual Application Assistant · topic · close icon · How does applying work?");
});

it("records Adobe Analytics, Contentsquare, or both from saved mappings", () => {
  const definitions = [
    { id: analyticsTagId("home", "page", "page"), label: "Home", type: "Page", appearance: "/", adobe: "home-view", contentsquare: null, expected: ["Adobe Analytics · home-view"] },
    { id: analyticsTagId("app-shell", "link", "skip-to-content"), label: "Skip to main content", type: "Link", appearance: "Top of page · skip link", adobe: null, contentsquare: "skip-link", expected: ["Contentsquare · skip-link"] },
    { id: analyticsTagId("coverage", "button", "confirm-remove-coverage"), label: "Remove", type: "Button", appearance: "Coverage page · Coverage summary · selected coverage", adobe: "remove-coverage", contentsquare: "remove-button", expected: ["Adobe Analytics · remove-coverage", "Contentsquare · remove-button"] },
  ];
  const saved = structuredClone(catalog);
  for (const definition of definitions) {
    const tag = saved.analyticsTags.find(tag => tag.id === definition.id)!;
    tag.adobe.mapping = definition.adobe;
    tag.contentsquare.mapping = definition.contentsquare;
  }
  const rows = analyticsLibraryRows(saved, "asce");
  for (const definition of definitions) {
    expect(forComponent(rows, definition.label, definition.type, definition.appearance)?.tracking).toEqual(definition.expected);
  }
});

it("groups shared buttons and keeps page-specific vendor mappings tied to their location", () => {
  const saved = structuredClone(catalog);
  for (const tag of saved.analyticsTags) {
    if (tag.kind === "navigation" && tag.elementKey === "next" && tag.pageId === "membership") tag.adobe.mapping = "membership-next";
    if (tag.kind === "navigation" && tag.elementKey === "next" && tag.pageId === "eligibility") tag.adobe.mapping = "eligibility-next";
  }
  const rows = analyticsLibraryRows(saved, "asce");
  const nextButtons = rows.filter(row => row.label === "Next / submit");
  expect(nextButtons).toHaveLength(1);
  expect(nextButtons[0]).toMatchObject({
    type: "Button",
    appearances: expect.arrayContaining(["Membership page · form actions", "Eligibility page · form actions"]),
    tracking: expect.arrayContaining([
      "Adobe Analytics · membership-next (Membership page · form actions)",
      "Adobe Analytics · eligibility-next (Eligibility page · form actions)",
    ]),
  });
  expect(rows.filter(row => row.label === "Back")).toHaveLength(1);
  expect(rows.filter(row => row.label === "Back (drawer)")).toEqual([expect.objectContaining({
    type: "Button",
    appearances: ["Application menu · nested drawer header", "Home page · Application Review drawer · QuickDecision℠ header"],
    tracking: [],
  })]);
  const cancelActions = rows.filter(row => ["Cancel list edit", "Cancel list item removal"].includes(row.label));
  expect(cancelActions).toHaveLength(2);
  expect(cancelActions.flatMap(row => row.appearances.filter(appearance => appearance.includes("Child eligibility section")))).toEqual([
    "Eligibility page · Child eligibility section · child editor",
    "Eligibility page · Child eligibility section · child removal confirmation",
  ]);
});

it("groups product actions and preserves shared vendor tags with product-specific overrides", () => {
  const saved = structuredClone(catalog);
  const addCoverage = saved.analyticsTags.find(tag => tag.id === analyticsTagId("coverage", "button", "add-product"))!;
  addCoverage.adobe.mapping = "add-product";
  addCoverage.contentsquare.mapping = "product-card-add";
  const termKey = "add-product:li-term";
  saved.analyticsTags.push({
    ...addCoverage,
    id: analyticsTagId("coverage", "button", termKey),
    elementKey: termKey,
    adobe: { ...addCoverage.adobe, mapping: "add-term-life" },
    contentsquare: { ...addCoverage.contentsquare, mapping: null },
  });
  const rows = analyticsLibraryRows(saved, "asce");
  const addRows = rows.filter(row => row.label === "Add coverage");
  const removeRows = rows.filter(row => row.label === "Remove selected coverage");
  expect(addRows).toHaveLength(1);
  expect(removeRows).toHaveLength(1);
  const [add] = addRows;
  expect(add.type).toBe("Checkbox");
  expect(add.sharedAppearance).toMatchObject({
    area: "Coverage page · Product card",
    items: expect.arrayContaining(["Group Term Life Insurance", "Group Disability Income Insurance"]),
  });
  expect(add.tracking).toEqual(expect.arrayContaining([
    "Adobe Analytics · add-term-life (Coverage page · Product card · Group Term Life Insurance)",
    "Contentsquare · product-card-add",
  ]));
  expect(removeRows[0].sharedAppearance).toMatchObject({
    area: "Coverage summary drawer · opens from Coverage page or header",
    items: add.sharedAppearance?.items,
  });
  expect(rows.some(row => row.label === "Remove Group Term Life Insurance")).toBe(false);
});

it("preserves the selected Site's effective component inventory", () => {
  const rows = analyticsLibraryRows(catalog, "ama-gi");
  expect(rows.some(row => row.appearances.some(appearance => appearance.includes("Quote calculator")))).toBe(false);
  expect(rows.some(row => row.type === "Link" && row.appearances.some(appearance => appearance.startsWith("Application menu · Contact Us")))).toBe(true);
  expect(rows.some(row => row.type === "Link" && row.appearances.some(appearance => appearance.startsWith("Footer · contact information")))).toBe(true);
  expect(rows.some(row => row.key.includes("new-application"))).toBe(false);
  expect(forComponent(rows, "Back (drawer)", "Button")?.appearances).toEqual(["Application menu · nested drawer header"]);
});

it("projects the Home quote drawer controls for both quote presentations and only supported layouts", () => {
  const library = resolveCompiledPrototypeLibrary(catalog.data, "asce", "quote-controls");
  for (const homePageVariant of ["default", "quoteFirst", "hero-image"] as const) {
    for (const defaultTemplate of ["multi", "express", "single"] as const) {
      const controls = renderedControlRows([{ ...library, client: { ...library.client, features: {
        ...library.client.features, homePageVariant, defaultTemplate,
      } } }]);
      expect(controls.some(row => row.id === analyticsTagId("home", "button", "quote-get-estimates"))).toBe(defaultTemplate !== "single" && homePageVariant !== "hero-image");
      expect(controls.some(row => row.label === "Explore more")).toBe(defaultTemplate !== "single" && homePageVariant !== "quoteFirst");
      const resume = controls.find(row => row.id === analyticsTagId("home", "button", "resume-application"));
      if (defaultTemplate === "single") expect(resume).toBeUndefined();
      else expect(resume).toMatchObject({ kind: "button", label: library.content.home.hero.secondaryCtaLabel });
      expect(controls.some(row => row.id === analyticsTagId("home", "button", "quote-continue"))).toBe(false);
    }
  }
});

it('places configured representative and scheduling controls in the enabled assistant', () => {
  const asce = analyticsLibraryRows(catalog, 'asce');
  const ama = analyticsLibraryRows(catalog, 'ama');

  expect(forComponent(asce, 'Speak with a representative', 'Button')?.appearances).toContain('Virtual Application Assistant · General support summary');
  expect(forComponent(ama, 'Schedule with an insurance specialist', 'Button')?.appearances).toContain('Virtual Application Assistant · General support summary');
  expect(forComponent(ama, 'Schedule a Call', 'Modal')?.appearances).toContain('Virtual Application Assistant · scheduling dialog');
  expect([...asce, ...ama].some(row => row.appearances.some(appearance => appearance.startsWith('Header · help banner')))).toBe(false);
});
