import { readFileSync } from "node:fs";
import { ApplicationFormProvider } from "../../app/ApplicationFormContext";
import { act, createElement as h, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Routes, Route, useLocation, Link as RouterLink } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider, useTheme } from "@mui/material/styles";
import AdminCenterShell from "../../components/admin/AdminCenterShell";
import { createAppTheme } from "../../app/theme";
import PortalLibrary from "./PortalLibrary";
import PortalAdmin from "../PortalAdmin";
import AccessibilityWorkspace from "./AccessibilityWorkspace";
import { accessibilityCriteria } from "../../content/docs/accessibility";
import MockEmailPreview from "../MockEmailPreview";
import BrowseTable from "../../components/docs/BrowseTable";
import { projectLibraryCatalog, readLibraryCatalog, readLibraryIdentities, type LibraryCatalog } from "../../services/libraryCatalogService";

import { analyticsProperties, analyticsTagId, type AnalyticsTag } from "../../domain/analytics";
import { requirementChanges } from "./library/RequirementChangesLibrary";
import { applicationFormRows } from "../../domain/applicationForms";
vi.mock("../../services/libraryCatalogService", async importOriginal => ({
  ...await importOriginal<typeof import("../../services/libraryCatalogService")>(),
  readLibraryCatalog: vi.fn(),
  readLibraryIdentities: vi.fn(),
}));
const savedTag: AnalyticsTag = {
  id: analyticsTagId("eligibility", "field", "birth-date"),
  elementKey: "birth-date", pageId: "eligibility", label: "Stored analytics control", kind: "field",
  events: ["change"], sites: ["waepa"], status: "proposed", trigger: "change",
  permittedProperties: analyticsProperties, description: "Stored description", source: "prototype-definition",
  sourceFile: "test", condition: "",
  adobe: { mapping: null, status: "not-configured" }, contentsquare: { mapping: null, status: "not-configured" },
};
const catalog: LibraryCatalog = { revision: "test", data: JSON.parse(readFileSync("public/catalog/portal.json", "utf8")).data, analyticsTags: [savedTag] };
const projectedCatalog = projectLibraryCatalog(catalog);
let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, String(value)),
    removeItem: (key: string) => storage.delete(key),
    clear: () => storage.clear(),
    key: (index: number) => [...storage.keys()][index] ?? null,
    get length() { return storage.size; },
  });
  vi.mocked(readLibraryCatalog).mockReset().mockResolvedValue(projectedCatalog);
  vi.mocked(readLibraryIdentities).mockReset().mockResolvedValue(catalog.data);
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
function Location() { return h("output", { "data-location": true }, useLocation().pathname + useLocation().search); }
async function render(path: string, element: ReactNode = h(PortalLibrary), route = "/admin-center/library/:domainId?") {
  await act(async () => root.render(h(ThemeProvider, { theme: createAppTheme({ type: "preset", preset: "default" }) }, h(MemoryRouter, { key: path, initialEntries: [path] }, h(Routes, null, h(Route, { path: route, element: h(ApplicationFormProvider, null, element) })), h(Location)))));
  await act(() => vi.dynamicImportSettled());
}

it('opens the local Library overview using only Site identities', async () => {
  vi.stubEnv('VITE_MOCK_PLATFORM_ENABLED', 'true');
  await render('/admin-center/library');
  expect(container.querySelector('a[href="/admin-center/sites"]')?.textContent).toBe('View Site portfolio');
  expect(readLibraryIdentities).toHaveBeenCalledTimes(1);
  expect(readLibraryCatalog).not.toHaveBeenCalled();
});

it('links the legacy Portal Admin hub to the shared Site portfolio', async () => {
  await render('/portal-admin', h(PortalAdmin), '*');
  expect(container.querySelector('a[href="/admin-center/sites"]')?.textContent).toBe('View Site portfolio');
  await click(tab('Portal Projects'));
  expect(container.querySelector('a[href="/portal-template-project"]')).not.toBeNull();
});

it("shows ASCE Pages from the shared catalog with requirements, fields and saved preview routes", async () => {
  vi.mocked(readLibraryCatalog).mockResolvedValue({ ...JSON.parse(readFileSync("public/catalog/portal.json", "utf8")), revision: "saved-asce" });
  await render("/admin-center/library/pages?scope=effective&site=asce");
  expect([...container.querySelectorAll("th")].map(header => header.textContent)).toEqual(["Page", "Flow", "Requirement", "Sections", "Fields", "Components"]);
  expect(container.querySelector('[aria-label="Pages filters"] input')?.getAttribute("type")).toBe("text");
  expect(container.querySelector('[aria-label="Pages filters"] [role="combobox"]')).toBeNull();
  const table = container.querySelector('table[aria-label="Pages"]')!;
  expect(table.querySelectorAll("tbody tr").length).toBeGreaterThan(20);
  const ci = [...table.querySelectorAll("tbody tr")].find(row => row.querySelector("a")?.textContent === "Health QD")!;
  expect(ci.textContent).toContain("Application");
  expect(ci.textContent).toContain("Required");
  expect(ci.querySelector("a")?.getAttribute("href")).toContain("/health-qd?");
  const disabled = [...table.querySelectorAll("tbody tr")].find(row => row.querySelector("td")?.textContent === "Health SI")!;
  expect(disabled.textContent).toContain("Required");
  expect(disabled.querySelector("td:first-child a")).not.toBeNull();
  expect(table.textContent).toContain("Add/edit child modal");
  expect(table.textContent).toContain("Member verification modal");
  const profileUrl = new URL(table.querySelector<HTMLAnchorElement>('a[href*="/profile?"]')!.href);
  expect(profileUrl.searchParams.get("site")).toBe("asce");
  expect(profileUrl.searchParams.get("autofill")).toBe("profile");
  expect(profileUrl.searchParams.get("template")).toBe("multi");
});
it("shows inherited collection requirements in Configurations", async () => {
  await render("/admin-center/library/configurations?site=asce");
  const table = container.querySelector('table[aria-label="Configurations"]')!;
  for (const label of ["Beneficiary collection", "Payment collection"]) {
    expect([...table.querySelectorAll("tbody tr")].some(row => row.textContent?.includes(label))).toBe(true);
  }
});
it("shows field requirements in Validation instead of the field catalog", async () => {
  await render("/admin-center/library/fields?site=asce&q=first-name");
  const fields = container.querySelector('table[aria-label="Fields"]')!;
  expect(fields.querySelector("thead")?.textContent).not.toContain("Requirement");
  await render("/admin-center/library/validation?site=asce&q=first-name");
  expect(container.querySelector('table[aria-label="Validation"]')?.textContent).toContain("Required");
});
const tab = (label: string) => [...container.querySelectorAll<HTMLElement>('[role="tab"]')].find((element) => element.textContent === label)!;
async function click(element: HTMLElement) {
  await act(async () => element.click());
  await act(() => vi.dynamicImportSettled());
}
const location = () => container.querySelector("output")!.textContent!;
async function chooseSite(id: string) {
  const selector = container.querySelector('[aria-label="Site scope selector"]')!;
  await click(selector.querySelector<HTMLElement>('button[aria-label="Open"]')!);
  const name = id === 'all' ? 'Global template' : catalog.data.sites.find(site => site.key === id)?.name;
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(option => option.textContent === name)!;
  await click(option);
}


describe("stored Portal Library navigation", () => {
  it('shows scoped atomic rule coverage separately from the business rule catalog', async () => {
    await render('/admin-center/library/coverage-review?site=ama');
    const table = container.querySelector('table[aria-label="Rule coverage review"]')!;
    expect(table).not.toBeNull();
    expect(table.textContent).toContain('Applicant type restricts available coverage categories');
    expect(table.textContent).toContain('Review pending');
    expect(table.textContent).not.toContain('GI employer and employment start date');
    expect(tab('Rules').getAttribute('aria-selected')).toBe('true');
    expect(tab('Rule coverage review').getAttribute('aria-selected')).toBe('true');
    expect(location()).toBe('/admin-center/library/rules?site=ama&view=review');
  });
  it('keeps Coverage easy to reach from Business rules', async () => {
    await render('/admin-center/library/rules?site=asce');
    expect(tab('Rules').getAttribute('aria-selected')).toBe('true');
    expect(tab('Coverage')).toBeDefined();
    expect(tab('Formulas')).toBeUndefined();
    expect(tab('Patterns')).toBeUndefined();
    expect(tab('Flags')).toBeUndefined();
    expect(tab('Products & riders')).toBeUndefined();
    expect(container.querySelector('table[aria-label="Business rules"]')?.textContent).not.toContain('Stored policy');
    await click(tab('Configurations'));
    await click(tab('URL parameters'));
    const table = container.querySelector('table[aria-label="URL parameters"]')!;
    expect(table.textContent).toContain('Values and examples');
    expect(table.textContent).toContain('No site assignment recorded');
    expect(container.querySelectorAll('table')).toHaveLength(1);
  });
  it('keeps foundation references and exposes the Storybook component reference in Library', async () => {
    await render('/admin-center/library/themes?site=asce');
    expect(container.textContent).toContain('Application theme preview');
    expect(container.querySelector('a[href*="foundations-icons--icons"]')).not.toBeNull();
    await render('/admin-center/library/accessibility?site=asce');
    expect(container.querySelector('table[aria-label="Accessibility concerns"]')).not.toBeNull();
    expect(container.querySelector('a[href*="guidelines-accessibility"]')).toBeNull();
    await render('/admin-center/library/components?site=asce');
    expect(tab('Components').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('table[aria-label="Components"]')).not.toBeNull();
  });
  it("retains the AA target and shows scoped concerns with official tooling links", async () => {
    await render('/admin-center/library/accessibility?site=waepagi');
    expect(tab('Accessibility').getAttribute('aria-selected')).toBe('true');
    expect(accessibilityCriteria).toHaveLength(55);
    expect(new Set(accessibilityCriteria.map(row => row.id)).size).toBe(55);
    expect(accessibilityCriteria.some(row => row.id === '4.1.1')).toBe(false);
    expect(accessibilityCriteria.filter(row => row.level === 'AA')).toHaveLength(24);
    expect(container.textContent).toContain('WCAG 2.2 AA assessment covers the applicant flow');
    expect(container.textContent).toContain('Assessment is pending');
    expect(container.querySelector('a[href="https://developer.chrome.com/docs/lighthouse/overview"]')).not.toBeNull();
    expect(container.querySelector('table[aria-label="Accessibility concerns"]')?.textContent).toContain('Needs review');
    expect(container.textContent).toContain('Assessment is pending for waepagi');
    await chooseSite('all');
    expect(container.textContent).toContain('Assessment is pending for all prototype sites');
  });
  it("opens the canonical Library assessment from the old Admin accessibility URL", async () => {
    const routes = h(Routes, null,
      h(Route, { path: 'accessibility', element: h(AccessibilityWorkspace) }),
      h(Route, { path: 'library/:domainId', element: h(PortalLibrary) }));
    await render('/admin-center/accessibility?site=asce', routes, '/admin-center/*');
    expect(location()).toBe('/admin-center/library/accessibility?site=asce');
    expect(container.textContent).toContain('Accessibility tracking setup pending');
    expect(container.textContent).toContain('No Siteimprove scan results are available');
    expect(container.textContent).toContain('WCAG 2.2 AA assessment covers the applicant flow');
    expect(container.querySelectorAll('table[aria-label="Accessibility concerns"]')).toHaveLength(1);
  });
  it("opens Site information first and displays the saved branding and TPA details", async () => {
    await render('/admin-center/library?site=asce');
    expect(tab('Overview').getAttribute('aria-selected')).toBe('true');
    expect(tab('Site information').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelectorAll('table')).toHaveLength(1);
    const table = container.querySelector('table[aria-label="Site information"]')!;
    expect([...table.querySelectorAll('thead th')].map(cell => cell.textContent)).toEqual(['Site', 'Logo', 'TPA', 'Association']);
    const [site, logo, tpa, association] = table.querySelectorAll('tbody tr > *');
    expect(site.textContent).toBe('asce');
    const prototype = site.querySelector<HTMLAnchorElement>('a')!;
    expect(new URL(prototype.href).searchParams.get('site')).toBe('asce');
    expect(prototype.getAttribute('aria-label')).toBe('asce prototype');
    expect(logo.querySelector('img')?.getAttribute('src')).toBeTruthy();
    expect(tpa.textContent).toMatch(/^Pearl Insurance1200 E\. Glen Avenue.*\(800\) 650-2723.*customerservice@asceinsurance\.com.*asceinsurance\.com$/s);
    expect(association.textContent).toMatch(/^American Society of Civil Engineers.*1200 E\. Glen Avenue.*\(888\) 554-7255.*customerservice@asceinsurance\.com.*asceinsurance\.com$/s);
    expect(table.textContent).not.toMatch(/Association contexts|Administration contact|Call:/);
    expect(container.textContent).not.toContain('MCR Associations!D16');
  });
  it('keeps the effective administrator phone when the TPA has its own contact profile', async () => {
    const data = { ...projectedCatalog.data, organizationProfiles: projectedCatalog.data.organizationProfiles.map(row => row.organizationKey === 'tpa-asce'
      ? { ...row, definition: { ...row.definition, support: { phone: '8005550199', email: 'tpa@example.invalid' } } } : row) };
    vi.mocked(readLibraryCatalog).mockResolvedValue({ ...projectedCatalog, data });
    await render('/admin-center/library/overview?site=asce');
    const [, tpa, association] = container.querySelectorAll('table[aria-label="Site information"] tbody td');
    expect(tpa.querySelector('a[href^="tel:"]')?.getAttribute('href')).toBe('tel:8006502723');
    expect(tpa.querySelector('a[href^="mailto:"]')?.getAttribute('href')).toBe('mailto:tpa@example.invalid');
    expect(association.querySelector('a[href^="tel:"]')?.getAttribute('href')).toBe('tel:8885547255');
  });
  it('shows shared contact details once and retains the assigned contact name', async () => {
    await render('/admin-center/library/overview?site=isitrust');
    const [, tpa, association] = container.querySelectorAll('table[aria-label="Site information"] tbody td');
    expect(tpa.textContent?.match(/AIS Administrators, Inc\./g)).toHaveLength(1);
    expect(association.textContent).toContain('Same contact as TPA');
    expect(association.querySelector('a')).toBeNull();
  });
  it("opens Site information from the retired requirements report URL", async () => {
    await render("/admin-center/library/overview?site=asce&view=requirements");
    expect(location()).toBe("/admin-center/library/overview?site=asce");
    expect(container.querySelector('table[aria-label="Site information"]')).not.toBeNull();
    expect(container.textContent).not.toContain("Download full requirements");
    expect(container.querySelector("iframe")).toBeNull();
  });
  it.each([
    { association: 'WAEPA', standard: 'waepa', sibling: 'waepagi', standardProduct: 'Short-Term Disability' },
    { association: 'AMA', standard: 'ama', sibling: 'amagi', standardProduct: 'Group 20-Year Level Term Life Insurance' },
  ])("groups $association Site acronyms and keeps coverage scoped to the selected Site", async ({ association, standard, sibling, standardProduct }) => {
    await render(`/admin-center/library/coverage?site=${standard}`);
    expect(container.querySelectorAll('table')).toHaveLength(1);
    expect(container.querySelector('table[aria-label="Coverages"]')?.textContent).toContain(standardProduct);
    expect(tab('Coverage').getAttribute('aria-selected')).toBe('true');
    await click(container.querySelector<HTMLElement>('[aria-label="Site scope selector"] button[aria-label="Open"]')!);
    const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')]
      .filter(option => option.parentElement?.parentElement?.querySelector('.MuiAutocomplete-groupLabel')?.textContent === association);
    expect(options.map(option => option.textContent)).toEqual([standard, sibling]);
    expect(options[0].parentElement).toBe(options[1].parentElement);
    await click(options[1]);
    expect(location()).toBe(`/admin-center/library/coverage?site=${sibling}`);
    const coverage = container.querySelector('table[aria-label="Coverages"]')!;
    expect(coverage.textContent).toContain('Group Term Life');
    expect(coverage.textContent).not.toContain(standardProduct);
  });
  it('groups both AVMA Site acronyms and opens Graduate without changing the Association', async () => {
    await render('/admin-center/library/overview?site=avma');
    expect(location()).toBe('/admin-center/library/overview?site=avmalifetrust');
    await click(container.querySelector<HTMLElement>('[aria-label="Site scope selector"] button[aria-label="Open"]')!);
    const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')]
      .filter(option => option.parentElement?.parentElement?.querySelector('.MuiAutocomplete-groupLabel')?.textContent === 'avmalifetrust');
    expect(options.map(option => option.textContent)).toEqual(['avmalifetrust', 'avmalifetrustgrad']);
    await click(options[1]);
    expect(location()).toBe('/admin-center/library/overview?site=avmalifetrustgrad');
    const row = container.querySelector('table[aria-label="Site information"] tbody tr')!;
    expect(row.querySelector('th')?.textContent).toBe('avmalifetrustgrad');
    expect(row.querySelector('a')?.getAttribute('href')).toContain('site=avmalifetrustgrad');
  });
  it('keeps Sites with the same Association acronym in distinct groups', async () => {
    const associationEntities = catalog.data.associationEntities.map(association => association.key === 'asce' ? { ...association, acronym: 'AMA' } : association);
    vi.mocked(readLibraryIdentities).mockResolvedValue({ sites: catalog.data.sites, associationEntities });
    await render('/admin-center/library/overview?site=asce');
    await click(container.querySelector<HTMLElement>('[aria-label="Site scope selector"] button[aria-label="Open"]')!);
    const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')];
    const optionGroup = (label: string) => options.find(option => option.textContent === label)?.parentElement;
    expect(optionGroup('ama')).toBe(optionGroup('amagi'));
    expect(optionGroup('asce')).not.toBe(optionGroup('ama'));
  });
  it("keeps Admin Center responsive breakpoints independent of a single-page applicant theme", async () => {
    const applicantTheme = createAppTheme({ type: "preset", preset: "default" }, { forceMobileLayout: true });
    function ThemeProbe() {
      const theme = useTheme();
      return h("output", { "data-breakpoints": true }, `${theme.breakpoints.values.md}/${theme.breakpoints.values.lg}`);
    }
    await act(async () => root.render(h(ThemeProvider, { theme: applicantTheme },
      h(MemoryRouter, { initialEntries: ["/admin-center/library"] }, h(Routes, null,
        h(Route, { path: "/admin-center", element: h(AdminCenterShell) },
          h(Route, { path: "library", element: h(ThemeProbe) })))))));
    expect(applicantTheme.breakpoints.values.lg).toBe(1_000_000);
    expect(container.querySelector('[data-breakpoints]')?.textContent).toBe("900/1200");
  });
  // User-defined change boundaries and manual checks: docs/portal-library-acceptance.md.
  it("shows flow decisions in tables and keeps diagrams hidden", async () => {
    await render("/admin-center/library/flows?site=waepa&view=steps");
    expect(container.querySelector('[aria-label="Flow views"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Flow views"]')).not.toBeNull();
    expect(container.querySelector('table[aria-label="Flows"]')).toBeNull();
    expect(container.querySelector('table[aria-label="Flow decisions"]')).not.toBeNull();
    expect(container.querySelector('.react-flow')).toBeNull();
    await click(tab('Save'));
    expect(container.querySelector('table[aria-label="Flow decisions"]')?.textContent).toContain('Technical failure');
    await click(tab('Diagram'));
    expect(container.querySelector('table[aria-label="Flow decisions"]')).toBeNull();
  });
  it("uses authored flow titles and page references for the selected Site", async () => {
    const saved = structuredClone(catalog);
    saved.data.flows.find(flow => flow.definition.id === "advisor")!.definition.title = "Saved advisor journey";
    vi.mocked(readLibraryCatalog).mockResolvedValue(saved);
    await render("/admin-center/library/flows?site=asce&flow=advisor&view=steps");
    expect(container.querySelector('[aria-label="Flow views"] [aria-selected="true"]')?.textContent).not.toBe("Saved advisor journey");
    const references = container.querySelector('table[aria-label="Flow decisions"]')!;
    expect(references.textContent).toContain("Preview");
    expect(references.textContent).not.toContain("Saved advisor journey");
  });
  it("uses the same Site route and layout for the interactive preview and Overview link", async () => {
    const saved = structuredClone(catalog);
    saved.data.pages.find(page => page.key === "home")!.definition.path = "/";
    vi.mocked(readLibraryCatalog).mockResolvedValue(saved);
    await render("/admin-center/library/site-preview?site=csea");
    expect(tab('Overview').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('[aria-label="Overview views"] [aria-selected="true"]')?.textContent).toBe('Site preview');
    const preview = container.querySelector("iframe")!;
    expect(new URL(preview.src).pathname).toBe("/");
    expect(new URL(preview.src).searchParams.get("site")).toBe("csea");
    expect(new URL(preview.src).searchParams.get("template")).toBe("single");
    await click(tab('Site information'));
    expect(container.querySelector<HTMLAnchorElement>('table[aria-label="Site information"] a[aria-label="csea prototype"]')?.href).toBe(preview.src);
    await click(tab('Site preview'));
    expect(container.querySelector('iframe')).not.toBeNull();
  });
  it("moves template selection into Configurations and preserves old bookmarks", async () => {
    await render("/admin-center/library/templates?site=waepa");
    expect(tab("Templates")).toBeUndefined();
    expect(tab("Configurations")?.getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('table[aria-label="Theme & branding settings"]')?.textContent).toContain("Application template");
    expect(container.querySelector('table[aria-label="Theme & branding settings"]')?.textContent).toContain("Multi page");
  });

  it("shows Validations as a main tab and puts search first in every filter row", async () => {
    await render("/admin-center/library/pages?site=asce");
    expect(tab("Validations")).toBeDefined();
    const pageFilters = container.querySelector('[aria-label="Pages filters"]')!;
    expect(pageFilters.firstElementChild?.textContent).toContain("Search pages");
    expect([...container.querySelectorAll('[role="option"]')].some(option => option.textContent === "Validation")).toBe(false);
    const membership = [...container.querySelectorAll('table[aria-label="Pages"] tbody tr')].find(row => row.querySelector("a")?.textContent === "Membership")!;
    expect(membership.textContent).not.toContain("Membership ID");
    expect(membership.querySelector('a[href*="q=member-id"]')).not.toBeNull();
    expect(membership.querySelector("a")?.getAttribute("href")).toContain("/membership");
    expect(container.querySelector('table[aria-label="Pages"] thead')?.textContent).not.toContain("Preview");
    await click(tab("Fields"));
    expect(container.querySelector('[aria-label="Fields filters"]')?.firstElementChild?.textContent).toContain("Search fields");
    expect(container.querySelector('[aria-label="Fields filters"]')?.textContent).not.toContain("Records");
    await click(tab("Validations"));
    const validation = container.querySelector('table[aria-label="Validation"]')!;
    expect(validation.textContent).toContain("Validation rule");
    expect(validation.textContent).toContain("Error message");
    expect(container.querySelector('[aria-label="Validation filters"]')?.textContent).not.toContain("Records");
  });
  it("shows AMA's physician membership fields in Fields and their spouse condition in Validation", async () => {
    await render("/admin-center/library/fields?site=ama&pages=membership");
    const table = container.querySelector('table[aria-label="Fields"]')!;
    expect(table.textContent).toContain("Ama physician first name");
    expect(table.textContent).toContain("Ama physician email");
    expect(container.querySelector('table[aria-label="Field usage"]')?.textContent).toContain("Membership page · Member");
    expect(table.querySelector("thead")?.textContent).not.toContain("When shown");
    expect(table.textContent).not.toContain("member-id");
    await render("/admin-center/library/validation?site=ama&table=validation&q=ama-physician-email");
    // The physician email validates its format only under the spouse condition.
    expect(container.querySelector('table[aria-label="Validation"]')?.textContent).toContain("Valid email address");
    expect(container.querySelector('table[aria-label="Validation"]')?.textContent).toContain("Enter a valid email address.");
    expect(container.querySelector('table[aria-label="Validation"]')?.textContent).toContain("Spouse of Physician");
  });
  it("separates saved field definitions from usage and retains Storybook links and authored options", async () => {
    vi.mocked(readLibraryCatalog).mockResolvedValue({ ...JSON.parse(readFileSync("public/catalog/portal.json", "utf8")), revision: "saved-fields" });
    await render("/admin-center/library/fields?site=all&q=state-province");
    const table = container.querySelector('table[aria-label="Fields"]')!;
    expect([...table.querySelectorAll("thead th")].map(cell => cell.textContent)).toEqual(["Field", "Input label", "Input type", "Component", "Keyboard", "Options", "Default", "Helper text"]);
    const state = table.querySelector("tbody tr")!;
    expect(state.querySelector("a")?.getAttribute("href")).toContain("forms-fieldrenderer--searchable-select");
    expect(state.querySelectorAll("li")).toHaveLength(67);
    expect(state.textContent).toContain('Alabama (AL)');
    await render("/admin-center/library/fields?site=asce&q=needs-annual-income");
    expect(container.querySelector('table[aria-label="Fields"]')?.textContent).not.toContain("Needs calculator drawer");
    expect(container.querySelector('table[aria-label="Field usage"]')?.textContent).toContain("Needs calculator drawer");
  });
  it("lists conditional member and spouse Coverage questions under the configured headings", async () => {
    await render("/admin-center/library/fields?site=all&pages=coverage");
    const table = container.querySelector('table[aria-label="Field usage"]')!;
    expect(table.textContent).toContain("Coverage page · Member · Personal Details");
    expect(table.textContent).toContain("Coverage page · Spouse · Personal Details");
    expect(table.textContent).toContain("Coverage page · Member · Work & Income");
    expect(table.textContent).toContain("Coverage page · Spouse · Work & Income");
    expect(table.querySelector('a[href*="q=tobacco-last-used"]')).not.toBeNull();
    expect(table.querySelector('a[href*="q=spouse-tobacco-products"]')).not.toBeNull();
    expect(table.textContent).not.toContain("Self Coverage Tobacco");
  });
  it("opens authored email requirements for All and a selected Site", async () => {
    await render("/admin-center/library/communications?site=all");
    expect(tab("Emails")).toBeDefined();
    expect(tab("Email previews")).toBeUndefined();
    expect(container.textContent).toContain("Application autosaved");
    expect(container.querySelector('table[aria-label="Email templates"] iframe')).toBeNull();
    await chooseSite("waepa");
    expect(tab("Emails")).toBeDefined();
    expect(tab("Email previews")).toBeUndefined();
    expect(container.textContent).toContain("Application autosaved");
    expect(tab("Stored records")).toBeUndefined();
    expect(tab("Templates")).toBeUndefined();
    expect(tab("Configuration Options")).toBeUndefined();
    await chooseSite("avmalifetrustgrad");
    expect(container.querySelector('table[aria-label="Email templates"]')?.textContent).toContain("Application autosaved");
  });
  it.each([
    ["site=waepagi", "waepagi"],
    ["site=waepa-gi", "waepagi"],
    ["site=ama-gi", "amagi"],
    ["site=avmalifetrustgrad&client=avma", "avmalifetrustgrad"],
    ["site=avma", "avmalifetrust"],
    ["site=unavailable-site", "unavailable-site"],
    ["client=waepa", "waepa"],
    ["client=waepagi", "waepagi"],
    ["client=avma", "avmalifetrust"],
    ["client=missing", "all"],
    ["", "all"],
  ])("redirects legacy email bookmarks to Communications (%s)", async (query, expectedSite) => {
    await render(`/mock-email-preview?${query}`, h(MockEmailPreview), "*");
    expect(location()).toBe(`/admin-center/library/communications?site=${expectedSite}`);
  });
  it('does not select a different flow when a client bookmark is outside the catalog scope', async () => {
    vi.mocked(readLibraryIdentities).mockResolvedValue({ ...catalog.data, sites: catalog.data.sites.filter(site => site.key === 'waepagi') });
    await render('/mock-email-preview?client=waepa', h(MockEmailPreview), '*');
    expect(location()).toBe('/admin-center/library/communications?site=all');
  });
  it("keeps the requested main tab order for All and a selected Site", async () => {
    vi.mocked(readLibraryCatalog).mockResolvedValue({ ...JSON.parse(readFileSync("public/catalog/portal.json", "utf8")), revision: "forms-navigation" });
    await render("/admin-center/library/forms");
    expect(tab("Canonical Review")).toBeUndefined();
    expect(tab("Template Standards")).toBeUndefined();
    const mainTabs = () => [...container.querySelectorAll('[aria-label="Portal Library domains"] [role="tab"]')].map(tab => tab.textContent);
    const expected = ['Overview', 'Pages', 'Forms', 'Fields', 'Components', 'Flows', 'Coverage', 'Rules', 'Validations', 'Configurations', 'Content', 'Emails', 'Accessibility', 'Analytics', 'Fresh-start changelog'];
    expect(mainTabs()).toEqual(expected);
    await chooseSite("asce");
    expect(mainTabs()).toEqual(expected);
  });
  it("lists the requirements change log with ID, description and reason", async () => {
    await render("/admin-center/library/changes");
    const table = container.querySelector('table[aria-label="Requirement changes"]')!;
    expect([...table.querySelectorAll('thead th')].map(cell => cell.textContent)).toEqual(["Change", "Description", "Reason"]);
    expect([...table.querySelectorAll('tbody tr')].map(row => row.querySelector('td')?.textContent)).toEqual(requirementChanges.map(change => change.id));
    expect(table.textContent).toContain("Sites that skip the landing page typically provide their own rate tool.");
  });
  it.each(["/admin-center/library/formulas?site=asce", "/admin-center/library/rules?site=asce&view=calculations"])("redirects retired mock formula bookmarks to Business rules (%s)", async path => {
    await render(path);
    expect(location()).toBe('/admin-center/library/rules?site=asce');
    expect(tab('Business rules').getAttribute('aria-selected')).toBe('true');
    expect(tab('Calculations')).toBeUndefined();
    expect(container.querySelector('table[aria-label="Formulas"]')).toBeNull();
  });
  it("keeps collection fields in Fields and page previews on page names", async () => {
    await render("/admin-center/library/pages?site=waepa&table=pages&q=eligibility");
    const table = container.querySelector('table[aria-label="Pages"]')!;
    expect(table.textContent).not.toContain("Your Child(ren)");
    expect(table.querySelector("details")).toBeNull();
    expect(table.querySelector('a[href*="/eligibility?"]')?.textContent).toBe("Eligibility");
    await render("/admin-center/library/fields?site=waepa&pages=eligibility&table=fields&q=child-first-name");
    expect(container.querySelector('table[aria-label="Field usage"]')?.textContent).toContain("Eligibility page");
    expect(container.querySelector('table[aria-label="Fields"] tbody')?.querySelectorAll('tr')).toHaveLength(1);
  });
  it("shows WAEPA's effective child collection fields", async () => {
    await render("/admin-center/library/fields?site=waepa&pages=eligibility&table=fields&q=child-first-name");
    expect(container.querySelector('table[aria-label="Fields"] tbody tr')).not.toBeNull();
    expect(container.querySelector('table[aria-label="Field usage"]')?.textContent).toContain("Eligibility page · Child");
  });
  it("uses authored analytics specifications for effective controls", async () => {
    await render("/admin-center/library/analytics?site=waepa&kind=field");
    const table = container.querySelector('table[aria-label="Analytics"]')!;
    expect(table.textContent).toContain("Stored description");
    expect(table.querySelectorAll("tbody tr")).toHaveLength(1);
    const labels = [...container.querySelectorAll('[aria-label="Analytics filters"] label')].map(label => label.textContent);
    expect(labels[0]).toBe("Search analytics");
    expect(labels).toContain("Element type"); expect(labels).toContain("Search analytics");
    expect(container.querySelector('a[href*="/library/pages"]')).not.toBeNull();
  });
  it("moves the theme preview to Site Builder and keeps branding settings in Configurations", async () => {
    await render("/admin-center/library/themes");
    expect(container.querySelector('[aria-label="Primary color picker"]')).toBeNull();
    expect(container.querySelector('table[aria-label="Theme & branding settings"]')).not.toBeNull();
    expect(container.querySelector('a[href="/admin-center/site-builder?view=theme&site=all"]')).not.toBeNull();
    expect(container.textContent).toContain("Application theme preview");
    expect(container.textContent).toContain("Branding guidelines");
  });
  it('unifies Content and exposes Emails as its own Library domain', async () => {
    vi.mocked(readLibraryCatalog).mockResolvedValue({ ...JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')), revision: 'unified-content' });
    await render('/admin-center/library/content?site=asce');
    expect(tab('Content').getAttribute('aria-selected')).toBe('true');
    expect(tab('CMS')).toBeUndefined();
    expect(container.querySelector('[aria-label="Content views"]')).toBeNull();
    expect(container.querySelector('label')?.textContent).not.toBe('View');
    expect(container.querySelector('table[aria-label="Content"]')).not.toBeNull();
    await click(tab('Emails'));
    expect(location()).toContain('/admin-center/library/emails');
    expect(tab('Emails').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('table[aria-label="Email templates"]')).not.toBeNull();
  });
  it('redirects duplicate view bookmarks to the canonical Content and Emails tabs', async () => {
    await render('/admin-center/library/pages?site=asce&pageView=content&table=pages&q=footer.terms-of-use-content.title');
    expect(location()).toBe('/admin-center/library/content?site=asce&table=content&q=footer.terms-of-use-content.title');
    expect(container.querySelectorAll('table[aria-label="Content"] tbody tr')).toHaveLength(1);
    expect(container.querySelector('table[aria-label="Pages"]')).toBeNull();
    await render('/admin-center/library/flows?site=asce&flow=emails&table=flows&q=resume-magic-link');
    expect(location()).toBe('/admin-center/library/emails?site=asce&table=emails&q=resume-magic-link');
    expect(container.querySelectorAll('table[aria-label="Email templates"] tbody tr')).toHaveLength(1);
    expect(container.querySelector('table[aria-label="Email templates"]')?.textContent).toContain('Application resume request');
    expect(container.querySelector('[aria-label="Flow views"]')).toBeNull();
  });
  it('shows one authored Payment validation per check', async () => {
    await render('/admin-center/library/validation?site=asce&view=pages&pages=payment');
    const table = container.querySelector('table[aria-label="Validation"]')!;
    const text = table.querySelector('tbody')?.textContent ?? '';
    expect(text.match(/Choose a payment method available for all products\./g)).toHaveLength(1);
    expect(text.match(/Choose a payment frequency available for all products\./g)).toHaveLength(1);
    expect(text).not.toContain('Authorize payment for your current selections');
    expect(table.querySelector('thead')?.textContent).not.toContain('Applies to');
  });
  it('lists the shared redirect component content cases from fresh start', async () => {
    await render('/admin-center/library/validation?site=asce&view=states');
    const table = container.querySelector('table[aria-label="Redirect-page content cases"]')!;
    expect(table).not.toBeNull();
    for (const key of ['400', '404', '500', 'technical-error', 'session-expired', 'maintenance']) expect(table.textContent).toContain(key);
    for (const key of ['save-failed', 'save-conflict', 'application-unavailable', 'outcome-unknown', 'link-expired']) expect(table.textContent).not.toContain(key);
    expect(container.textContent).toContain('Recovery pages use the shared application error component');
  });
  it('keeps configuration values under Configurations and links to the Coverage table', async () => {
    await render('/admin-center/library/configurations?site=asce&view=coverage&q=Coverage%20amount%20dropdown%20order');
    const setting = container.querySelector('table[aria-label="Configurations"] tbody')!;
    expect(setting.querySelectorAll('tr')).toHaveLength(1);
    expect(setting.textContent).toContain('Coverage amount dropdown order');
    expect(setting.textContent).toContain('Default: minimum-to-maximum');
    await click(container.querySelector<HTMLElement>('a[href="/admin-center/library/coverage?site=asce"]')!);
    expect(container.querySelector('table[aria-label="Coverages"]')).not.toBeNull();
    await click(tab('Rules'));
    expect(container.querySelector('table[aria-label="Business rules"]')?.textContent).not.toContain('Stored policy');
    expect(tab('Coverage policies')).toBeUndefined();
    expect(container.querySelector('[aria-label="Configuration types"]')).toBeNull();
  });
  it('preserves the Site and useful filters when opening legacy Coverage links', async () => {
    await render('/admin-center/library/products?site=asce&dataset=productIdentifiers&table=products&q=G-10500-1');
    expect(tab('Coverages').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('table[aria-label="Coverages"] tbody')?.textContent).toContain('G-10500-1');
    expect(location()).not.toContain('dataset=');
    await render('/admin-center/library/configurations?site=asce&view=coverage&coverageView=products&dataset=products&q=li-term');
    expect(tab('Coverages').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('table[aria-label="Coverages"] tbody')?.textContent).toContain('Group Term Life Insurance');
    await render('/admin-center/library/coverage?site=asce&dataset=productApplicantEligibility&product=li-term&table=rules');
    const products = container.querySelector('table[aria-label="Coverages"] tbody')!;
    expect(products.textContent).toContain('Requires Life coverage for the member');
    expect(products.textContent?.match(/Up to 1 Life plan/g)).toHaveLength(1);
    expect(products.querySelectorAll('tr')).toHaveLength(1);
    expect(products.querySelector('button')).toBeNull();
    await render('/admin-center/library/products?site=asce&dataset=productRiders&product=li-term');
    expect(tab('Riders').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('table[aria-label="Riders"] tbody')?.textContent).toContain('Chronic Illness Rider');
  });
  it('finds downstream G-numbers and shows the different roles inline', async () => {
    await render('/admin-center/library/coverage?site=avma&category=AD&q=G-14884-0');
    const summary = container.querySelector('table[aria-label="Coverages"] tbody')!;
    const accidentalDeath = [...summary.querySelectorAll('tr')].find(row => row.textContent?.includes('G-14884-10'))!;
    expect(accidentalDeath.textContent).toMatch(/G-14884-10[^\n]*portal placeholder/i);
    expect(accidentalDeath.textContent).toMatch(/G-14884-0[^\n]*premium rating.*policy issuance/i);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  it('shows separate business columns with the brochure as the only Coverage row link', async () => {
    await render('/admin-center/library/coverage?site=asce&q=G-10500-1');
    const table = container.querySelector('table[aria-label="Coverages"]')!;
    const row = table.querySelector('tbody tr')!;
    const headers = [...table.querySelectorAll('th')].map(th => th.textContent);
    expect(container.querySelector('[aria-label="Coverages table actions"]')).toBeNull();
    expect(container.textContent).not.toMatch(/Export CSV|Export XML/);
    expect(headers).toEqual(expect.arrayContaining(['Coverage', 'G-number', 'Plan code', 'Amount control', 'Residency exclusions', 'Payment frequencies']));
    expect(headers).not.toContain('Rate information');
    expect(row.textContent).not.toMatch(/prototype quotes|authoritative base premiums|rate inputs|rate modifiers/i);
    expect([...row.querySelectorAll('td')].map(td => td.textContent)).toEqual(expect.arrayContaining(['G-10500-1', '101']));
    expect(row.textContent).toContain('$2,000,000');
    expect(row.textContent).toContain('Member:\nDropdown\nDefault: $10,000');
    expect(row.textContent).toContain('Monthly\nQuarterly\nSemiannually\nAnnually\nDefault: Monthly');
    expect(row.textContent).toContain('Chronic Illness Rider (CIR) · Optional');
    expect(row.querySelectorAll('a')).toHaveLength(1);
    expect(row.querySelector('a')?.getAttribute('href')).toMatch(/\.pdf$/);
    expect(row.querySelector('[aria-expanded]')).toBeNull();
  });
  it('links authored CSEA rate documents alongside the product requirements', async () => {
    await render('/admin-center/library/coverage?site=csea&product=li-add');
    const table = container.querySelector('table[aria-label="Coverages"]')!;
    const links = [...table.querySelectorAll('a')];
    expect(links.find(link => link.textContent === 'Supplied AD&D benefits PDF')?.getAttribute('href')).toBe('/client/csea/rates/ADDBenefits.pdf');
    expect(links.some(link => link.textContent === 'Supplied AD&D rate image')).toBe(true);
    expect(table.textContent).not.toMatch(/prototype quotes|authoritative base premiums|rate inputs|rate modifiers/i);
  });
  it('shows benefit periods and rider conditions without disclosures', async () => {
    await render('/admin-center/library/coverage?site=asce&q=90 days');
    const row = container.querySelector('table[aria-label="Coverages"] tbody tr')!;
    expect(row.textContent).toContain('Group Disability Income Insurance');
    expect(row.textContent).toContain('90 days');
    await click(tab('Riders'));
    const table = container.querySelector('table[aria-label="Riders"]')!;
    expect(table.textContent).toContain('Chronic Illness Rider (CIR)');
    expect(table.textContent).toContain('Residency exclusions');
    expect(table.querySelector('tbody button, tbody a')).toBeNull();
    expect(container.textContent).toContain('Base coverage');
  });
  it("reports read errors and never displays a catalog fallback", async () => {
    vi.mocked(readLibraryCatalog).mockRejectedValue(new Error("Database unavailable"));
    await render("/admin-center/library/pages");
    expect(container.textContent).toContain("Database unavailable");
    expect(container.querySelector("table")).toBeNull();
  });
  it("uses the stored Association acronym for the Site selector group", async () => {
    const changed = structuredClone(catalog);
    changed.data.associationEntities.find(client => client.key === "asce")!.acronym = "SAVED ASSOCIATION";
    vi.mocked(readLibraryIdentities).mockResolvedValue(changed.data);
    await render("/admin-center/library/client-information?site=asce");
    const selector = container.querySelector('[aria-label="Site scope selector"]')!;
    expect(selector.querySelector<HTMLInputElement>('input')?.value).toBe('asce');
    await click(selector.querySelector<HTMLElement>('button[aria-label="Open"]')!);
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(row => row.textContent === 'asce');
    expect(option?.parentElement?.parentElement?.querySelector('.MuiAutocomplete-groupLabel')?.textContent).toBe('SAVED ASSOCIATION');
    expect(readLibraryIdentities).toHaveBeenCalledTimes(1);
    expect(readLibraryCatalog).toHaveBeenCalledExactlyOnceWith('asce');
  });
  it("shows a single template setting without placeholder templates", async () => {
    await render("/admin-center/library/configurations?site=all&view=theme&q=Application template");
    const table = container.querySelector('table[aria-label="Theme & branding settings"]')!;
    expect(table.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(table.textContent).toContain("Single page");
    expect(table.textContent).toContain("Multi page");
    expect(table.textContent).not.toContain("Fast Track");
  });

  it("links page components directly to Storybook alongside the Library component reference", async () => {
    vi.mocked(readLibraryCatalog).mockResolvedValue({ ...JSON.parse(readFileSync("public/catalog/portal.json", "utf8")), revision: "saved-components" });
    await render("/admin-center/library/pages?site=asce&table=pages&q=resume-code");
    const table = container.querySelector('table[aria-label="Pages"]')!;
    expect(tab("Components")).toBeDefined();
    expect(table.querySelector('a[href*="path=/story/"]')).not.toBeNull();
    expect(table.querySelector('a[href*="/library/components"]')).toBeNull();
    expect(table.textContent).not.toContain("Review page components");
  });
  it("shows rule categories, dependencies, and behavior without technical columns", async () => {
    await render("/admin-center/library/rules?site=all&q=Resolved next/back navigation");
    const table = container.querySelector('table[aria-label="Business rules"]')!;
    const headings = [...table.querySelectorAll('thead th')].map(cell => cell.textContent);
    expect(headings).not.toContain("Sequence");
    expect(headings).not.toContain("Owning definition");
    expect(headings).toContain("Category");
    expect(headings).toContain("Depends on");
    expect(table.textContent).toContain("Page advance");
    expect(table.querySelector('details')).toBeNull();
  });
  it("promotes feature descriptions and impacted areas to readable columns", async () => {
    await render("/admin-center/library/features?site=all");
    const table = container.querySelector('table[aria-label="Features"]')!;
    expect(table.textContent).not.toContain("View details");
    expect(table.querySelector('details')).toBeNull();
    expect([...table.querySelectorAll('thead th')].map(cell => cell.textContent)).toContain("Description");
  });
  it("replaces table filters on same-domain navigation without filtering sibling tables", async () => {
    const rows = [{ id: "alpha" }, { id: "beta" }];
    const columns = [{ id: "name", label: "Name", value: (row: { id: string }) => row.id }];
    const view = h("div", null,
      h(RouterLink, { to: "/admin-center/library/example?table=example&q=beta", children: "Next reference" }),
      h(BrowseTable<{ id: string }>, { label: "Example", tableName: "example", rows, columns, rowKey: row => row.id }),
      h(BrowseTable<{ id: string }>, { label: "Sibling", tableName: "sibling", rows, columns, rowKey: row => row.id }));
    await render("/admin-center/library/example?table=example&q=alpha", view);
    expect(container.querySelector('table[aria-label="Example"] tbody')?.textContent).toContain("alpha");
    await click(container.querySelector<HTMLAnchorElement>('a')!);
    const content = container.querySelector('table[aria-label="Example"] tbody')!.textContent!;
    expect(content).toContain("beta");
    expect(content).not.toContain("alpha");
    expect(container.querySelectorAll('table[aria-label="Sibling"] tbody tr')).toHaveLength(2);
  });
});

it.each(['all', 'asce'])('shows the global Forms inventory under %s with only the requested columns', async site => {
  await render(`/admin-center/library/forms?site=${site}&hosting=External`);
  const table = container.querySelector('table[aria-label="Forms"]')!;
  expect(tab('Forms')).toBeDefined();
  expect(table).not.toBeNull();
  expect([...table.querySelectorAll('tbody tr')]).toHaveLength(4);
  const headers = [...table.querySelectorAll('th')].map(header => header.textContent);
  expect(headers).toEqual(['Form', 'Hosting', 'Used in', 'Description']);
  const expected = applicationFormRows().filter(form => form.hosting === 'External');
  expect([...table.querySelectorAll('tbody tr')].map(row => row.querySelector('td')?.textContent)).toEqual(expected.map(form => form.name));
  expect(table.textContent).toContain('Collects identity-verification responses to authenticate an existing member through LexisNexis integration.');
  expect(table.textContent).toContain('LexisNexis');
  expect(table.querySelector(`a[href*="site=${site}"]`)).not.toBeNull();
  expect(container.textContent).toContain('Global template forms');
});

it('classifies portal resume code entry as internal despite external code delivery', async () => {
  await render('/admin-center/library/forms?site=asce&hosting=Internal&q=resume');
  const table = container.querySelector('table[aria-label="Forms"]')!;
  const rows = [...table.querySelectorAll('tbody tr')];
  expect(rows.map(row => row.querySelector('td')?.textContent)).toEqual(applicationFormRows().filter(form => ['resume-email-request', 'resume-delivery-method', 'resume-code'].includes(form.id)).map(form => form.name));
  expect(rows).toHaveLength(3);
  expect(table.textContent).toContain('Collects a phone-delivered verification code in the portal');
  expect(table.textContent).toContain('Code delivery uses LexisNexis.');
});

it('lists the shared dividend capability in the global Forms inventory', async () => {
  await render('/admin-center/library/forms?site=asce');
  expect(container.querySelector('table[aria-label="Forms"]')?.textContent).toContain('Dividend');
});
it('describes the Membership form data instead of displaying its applicant-facing subtitle', async () => {
  await render('/admin-center/library/forms?site=asce&q=membership');
  const table = container.querySelector('table[aria-label="Forms"]')!;
  expect(table.textContent).toContain('Collects membership attestation and configured membership details, plus the applicant’s name, email address and phone number.');
});


it('identifies the needs calculator by its containing App menu instead of a manually maintained page list', async () => {
  await render('/admin-center/library/forms?site=asce&q=needs-calculator');
  const row = container.querySelector('table[aria-label="Forms"] tbody tr')!;
  const cells = row.querySelectorAll('td');
  expect(cells[0].textContent).toBe('Coverage needs calculator');
  expect(cells[2].textContent).toBe('App menu');
  expect(cells[2].querySelector('a')?.getAttribute('href')).toContain('/library/components?site=asce');
});


it('uses configured display names for shared components in the Library', async () => {
  await render('/admin-center/library/components?site=asce&q=Repeated records');
  const names = [...container.querySelectorAll('table[aria-label="Components"] tbody tr')].map(row => row.querySelector('td')?.textContent);
  expect(names).toContain('Repeated records');
  expect(names).not.toContain('DynamicList');
});


it('uses the simplified inventory grouping from the approved workbook', async () => {
  await render('/admin-center/library/forms?site=asce');
  const rows = [...container.querySelectorAll('table[aria-label="Forms"] tbody tr')];
  expect(rows).toHaveLength(21);
  const names = rows.map(row => row.querySelector('td')?.textContent);
  expect(names.slice(0, 4)).toEqual(['DocuSign', 'Health (QuickDecision℠)', 'Credit card details', 'Member authentication']);
  expect(names).toContain(applicationFormRows().find(row => row.id === 'health-questionnaires')!.name);
  expect(names).toContain('Member verification');
  expect(names).not.toContain('Bank account details');
  expect(names).not.toContain('Child information');
  expect(rows.find(row => row.querySelector('td')?.textContent === 'Payment')?.textContent).toContain('bank account details');
  expect(rows.find(row => row.querySelector('td')?.textContent === 'Member verification')?.textContent).toContain('residential address');
});
