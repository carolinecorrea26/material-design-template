import { Blob as NodeBlob } from "node:buffer";
import { ApplicationFormProvider } from "../../app/ApplicationFormContext";
import { act, createElement as h, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Routes, Route, useLocation, Link as RouterLink } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { unzipSync } from "fflate";
import { ThemeProvider, useTheme } from "@mui/material/styles";
import AdminCenterShell from "../../components/admin/AdminCenterShell";
import { PortalUserContext } from "../../admin/AccountContext";
import { createAppTheme } from "../../app/theme";
import PortalLibrary from "./PortalLibrary";
import FilingWorkspace from "./FilingWorkspace";
import AccessibilityWorkspace from "./AccessibilityWorkspace";
import { accessibilityCriteria } from "../../content/docs/accessibility";
import MockEmailPreview from "../MockEmailPreview";
import BrowseTable from "../../components/docs/BrowseTable";
import { readLibraryCatalog, readLibraryIdentities, type LibraryCatalog } from "../../services/libraryCatalogService";

import { analyticsTagId, type AnalyticsTag } from "../../domain/analytics";
import { requirementChanges } from "./library/changes/RequirementChangesLibrary";
import { formulas } from "./library/rules/FormulasLibrary";
import { applicationFormRows } from "../../domain/applicationForms";
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';
vi.mock("../../services/libraryCatalogService", async importOriginal => ({
  ...await importOriginal<typeof import("../../services/libraryCatalogService")>(),
  readLibraryCatalog: vi.fn(),
  readLibraryIdentities: vi.fn(),
}));
const catalog: LibraryCatalog = { revision: "test", data: readSharedCatalogFile().data, analyticsTags: [] };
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
  vi.mocked(readLibraryCatalog).mockReset().mockResolvedValue(catalog);
  vi.mocked(readLibraryIdentities).mockReset().mockResolvedValue(catalog.data);
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
function Location() { return h("output", { "data-location": true }, useLocation().pathname + useLocation().search); }
async function render(path: string, element: ReactNode = h(PortalLibrary), route = "/admin-center/library/:domainId?") {
  await act(async () => root.render(h(ThemeProvider, { theme: createAppTheme({ type: "preset", preset: "default" }) }, h(MemoryRouter, { key: path, initialEntries: [path] }, h(Routes, null, h(Route, { path: route, element: h(ApplicationFormProvider, null, element) })), h(Location)))));
}

it('opens the local Library overview using only Site identities', async () => {
  vi.stubEnv('VITE_MOCK_PLATFORM_ENABLED', 'true');
  await render('/admin-center/library');
  expect(container.querySelector('a[href="/admin-center/sites"]')?.textContent).toBe('View Site portfolio');
  expect(readLibraryIdentities).toHaveBeenCalledTimes(1);
  expect(readLibraryCatalog).not.toHaveBeenCalled();
});

it("shows ASCE Pages from the shared catalog with requirements, fields and saved preview routes", async () => {
  vi.mocked(readLibraryCatalog).mockResolvedValue({ ...readSharedCatalogFile(), revision: "saved-asce" });
  await render("/admin-center/library/pages?scope=effective&site=asce");
  const table = container.querySelector('table[aria-label="Pages"]')!;
  expect([...table.querySelectorAll("th")].map(header => header.textContent)).toEqual(["Page ID", "Flow", "Requirement", "Related requirements", "Sections", "Fields", "Components", ...projectColumns]);
  expect(container.querySelector('[aria-label="Pages filters"]')).toBeNull();
  expect(table.querySelector('a[href*="q=express-payment-collection"]')?.textContent).toContain('Express after approval');
  expect(container.querySelector('table[aria-label="Express records"]')).toBeNull();
  expect(table.querySelectorAll("tbody tr").length).toBeGreaterThan(20);
  const ci = [...table.querySelectorAll("tbody tr")].find(row => row.querySelector("a")?.textContent === "Health QD")!;
  expect(ci.textContent).toContain("application");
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
  for (const [topic, label] of [["Beneficiary", "Beneficiary collection"], ["Payment", "Payment collection"]]) {
    await click([...container.querySelectorAll<HTMLButtonElement>('button[aria-controls^="configurationSection-"]')].find(button => button.textContent === topic)!);
    const table = await waitForTable("Configurations");
    await vi.waitFor(() => expect(table.textContent?.includes(label) || container.querySelector('table[aria-label="Configurations"]')?.textContent?.includes(label)).toBe(true));
  }
});
it("shows field requirements in Validation instead of the field catalog", async () => {
  await render("/admin-center/library/fields?site=asce&q=first-name");
  const fields = container.querySelector('table[aria-label="Fields"]')!;
  expect(fields.querySelector("thead")?.textContent).not.toContain("Requirement");
  await render("/admin-center/library/validation?site=asce&q=first-name");
  expect(container.querySelector('table[aria-label="Validation"]')?.textContent).toContain("required");
});
const tab = (label: string) => [...container.querySelectorAll<HTMLElement>('[role="tab"]')].find((element) => element.textContent === label)!;
async function click(element: HTMLElement) { await act(async () => element.click()); }
const location = () => container.querySelector("output")!.textContent!;
async function waitForTable(label: string) {
  const selector = 'table[aria-label="' + label + '"]';
  await vi.waitFor(() => expect(container.querySelector(selector)).not.toBeNull(), { timeout: 10000 });
  return container.querySelector(selector)!;
}
const projectColumns = ['Project state', 'Template'];
async function chooseSite(id: string) {
  const selector = container.querySelector('[aria-label="Site scope selector"]')!;
  await click(selector.querySelector<HTMLElement>('button[aria-label="Open"]')!);
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(option => {
    const label = option.textContent;
    return id === "all" ? label === "Global template" : label === id;
  })!;
  await click(option);
}

it("shows ordered Start new application paths and preserves them when switching Site", async () => {
  await render('/admin-center/library/rules?site=all');
  await click(tab('Start new application'));
  const section = () => container.querySelector('[aria-labelledby="start-application-paths"]')!;
  expect([...section().querySelectorAll('h3')].map(heading => heading.textContent)).toEqual([
    'Reset the current application', 'Start from Home', 'Carry quote choices into the application',
    'Open the embedded Single-page application', 'Start new from Advisor Send Confirmation',
    'Start from Advisor Login', 'Continue from Advisor Login', 'Start new from a recovery page or Receipt',
  ]);
  expect(section().querySelectorAll('ol')).toHaveLength(8);
  const home = () => section().querySelector('[aria-labelledby="home-start-and-resume"]')!;
  const steps = [...home().querySelectorAll('li')];
  expect(steps[1].textContent).toContain('entry notice');
  expect(steps[2].textContent).toBe('Reset the current application');
  expect(steps[3].textContent).toBe('Open Membership.');
  await click(steps[2].querySelector('button')!);
  expect(document.activeElement?.id).toBe('reset-application-draft');
  await chooseSite('asce');
  expect(location()).toBe('/admin-center/library/rules?site=asce&view=start-new');
  expect(home().textContent).toContain('Inherited global default');
  expect(home().querySelector('a[href*="pages-home-whole-page--entry-notice"]')).not.toBeNull();
  expect(section().querySelector('a[href*="pages-receipt-whole-page--missing-result"]')).not.toBeNull();
  expect(container.querySelectorAll('[role="combobox"]')).toHaveLength(1);
  expect(container.querySelector('table[aria-label="Express records"]')).toBeNull();
});

it.each(['rules', 'patterns', 'flags'])('opens shared Home notice content from %s with old Express scope', async domain => {
  await render(`/admin-center/library/${domain}?site=asce&view=start-new&projectState=Future&libraryTemplate=express`);
  const notice = [...container.querySelectorAll<HTMLAnchorElement>('a')].find(link => link.textContent === 'Entry notice wording')!;
  await click(notice);
  expect(location()).toBe('/admin-center/library/content?site=asce&q=home.landingNotice&table=content');
  expect((await waitForTable('Content')).querySelector('tbody tr')?.textContent).toContain('home.landing-notice');
});

it('shows the shared Resume sequence, retry branches and global settings with Site as the only filter', async () => {
  await render('/admin-center/library/rules?site=all&view=resume');
  expect(tab('Resume').getAttribute('aria-selected')).toBe('true');
  const view = () => container.querySelector('[aria-labelledby="resume-paths"]')!;
  const titles = (label: string) => [...view().querySelectorAll(`[aria-label="${label}"] h4`)].map(heading => heading.textContent);
  expect(titles('Resume entry paths')).toEqual(['Applicant from Home or recovery', 'Applicant invited by an advisor', 'Advisor Continue']);
  expect(titles('Shared verification steps')).toEqual([
    'Request a secure email link', 'Show the shared confirmation', 'Open the secure email link',
    'Choose Text or Call', 'Enter the phone code', 'Check the verification result',
    'Restore and open the authorized destination', 'Public confirmation remains',
  ]);
  expect(titles('Verification session expiry')).toEqual(['Session expired']);
  expect(view().textContent).toContain('Advisor retry needs the applicant identified again');
  expect(view().textContent).toContain('Phone-code request cooldown');
  await chooseSite('asce');
  expect(location()).toBe('/admin-center/library/rules?site=asce&view=resume');
  expect(view().textContent).toContain('This Site inherits the global recovery settings.');
  const settings = view().querySelector('table[aria-label="Resume settings"]')!;
  const matching = [...settings.querySelectorAll('tbody tr')].filter(row => row.textContent?.includes('Resume link validity (seconds)'));
  expect(matching).toHaveLength(1);
  expect([...matching[0].querySelectorAll('td')].slice(1).map(cell => cell.textContent)).toEqual(['600', 'Inherited global default']);
  expect(view().querySelector('#resume-link')?.parentElement?.querySelector('a[href*="--expired-advisor-link"]')).not.toBeNull();
  expect(container.querySelectorAll('[role="combobox"]')).toHaveLength(1);
  expect(container.querySelector('table[aria-label="Express records"]')).toBeNull();
});

it('shows the ordered form paths and retains the view and effective form settings when Site changes', async () => {
  await render('/admin-center/library/rules?site=all&view=form-transitions');
  expect(tab('Form transitions and saving').getAttribute('aria-selected')).toBe('true');
  const view = () => container.querySelector('[aria-labelledby="form-transition-paths"]')!;
  const steps = () => [...view().querySelectorAll('[aria-labelledby="form-next-transition"] ol li')];
  expect(steps().map(step => step.textContent)).toEqual([
    expect.stringContaining('Submit with the available Next'),
    'Validate the form before saving or advancing',
    'Show shared form transition feedback',
    'Apply the configured save before continuing',
    expect.stringContaining('If the page requires confirmation'),
    'Confirm a dependent-only Coverage selection',
    'Use the shared advisor handoff before leaving Profile',
    'Resolve the participating form destination',
    expect.stringContaining('Multi-page and Express'),
    'Show transient success notices for completed application transitions',
  ]);
  await click(steps()[3].querySelector('button')!);
  expect(document.activeElement?.id).toBe('form-next-save');
  expect(view().querySelector('[aria-labelledby="form-back-transition"]')?.textContent).toContain('preceding participating step');
  expect(view().querySelector('[aria-labelledby="form-browser-back"]')?.textContent).toContain('follows browser history');
  await chooseSite('asce');
  expect(location()).toBe('/admin-center/library/rules?site=asce&view=form-transitions');
  const order = view().querySelector('table[aria-label="Multi-page and Single-page intake form order"]')!;
  expect(order.textContent).not.toContain('Advisor Login');
  expect(order.textContent).toContain('Site page setting');
  const page = (label: string) => [...order.querySelectorAll('tbody tr')].find(row => row.querySelector('a')?.textContent === label);
  expect(page('Payment')?.querySelectorAll('td')[2].textContent).toBe('After approval');
  expect(page('Receipt')?.textContent).toContain('Read-only');
  expect(view().textContent).toContain('Advisor Login · Save on submit is skipped');
  expect(view().querySelector('table[aria-label="Form and application session settings"]')?.textContent).toContain('Application inactivity limit');
  expect(view().querySelector('[aria-labelledby="form-next-save"] a[href*="--initial-transition"]')).not.toBeNull();
  const expressPaths = view().querySelector('[aria-label="Express post-approval collection"]')!;
  expect(expressPaths.textContent).toContain('Beneficiary after approval · Intake continues at Contact');
  expect(expressPaths.textContent).toContain('Payment after approval · Intake continues at DocuSign');
  const beneficiary = expressPaths.querySelector<HTMLAnchorElement>('a[href*="express-beneficiary-collection"]')!;
  expect(new URLSearchParams(beneficiary.search).get('table')).toBe('express-records');
  expect(container.querySelectorAll('[role="combobox"]')).toHaveLength(1);
  expect(container.querySelector('table[aria-label="Express records"]')).toBeNull();
  await render('/admin-center/library/rules?site=asce&view=form-transitions&projectState=Future&libraryTemplate=express');
  const savingFlow = view().querySelector<HTMLAnchorElement>('a[href*="flow=autosave"]')!;
  expect(new URLSearchParams(savingFlow.search).get('projectState')).toBe('All');
  const intakePayment = view().querySelector<HTMLAnchorElement>('table a[href*="q=payment"]')!;
  expect(new URLSearchParams(intakePayment.search).get('libraryTemplate')).toBe('all');
  const expressContact = view().querySelector<HTMLAnchorElement>('[aria-label="Express post-approval collection"] a[href*="q=contact"]')!;
  expect(new URLSearchParams(expressContact.search).get('libraryTemplate')).toBe('express');
  const feedback = steps().at(-1)!.querySelector<HTMLAnchorElement>('a')!;
  await click(feedback);
  expect((await waitForTable('Business rules')).textContent).toContain('Show transient success notices for completed application transitions');
});

it('opens canonical Resume and form submission checks with Site as the only filter', async () => {
  await render('/admin-center/library/validation?site=asce&view=pages&pages=resume-workflow&projectState=Future&libraryTemplate=express');
  let table = await waitForTable('Validation');
  const rows = [...table.querySelectorAll('tbody tr')];
  expect(rows).toHaveLength(8);
  expect(rows.filter(row => row.textContent?.includes('Require the current unexpired phone code'))).toHaveLength(1);
  expect(table.textContent).toContain('Your verification code has expired.');
  expect(table.textContent).toContain('Advisors without their original lookup context');
  expect(container.querySelector('[aria-label="Validation filters"]')).toBeNull();
  await click(tab('Field errors'));
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('after applicant lookup');
  expect(table.textContent).toContain('Request link');
  expect(new URLSearchParams(location().split('?')[1]).has('libraryTemplate')).toBe(false);

  await render('/admin-center/library/validation?site=asce&view=pages&pages=form-route-page');
  table = await waitForTable('Validation');
  expect([...table.querySelectorAll('tbody tr')].map(row => row.textContent)).toEqual([
    expect.stringContaining('Validate using the effective field definition'),
    expect.stringContaining('Show the standard field-validation page alert'),
    expect.stringContaining('Run the page-specific acceptance check'),
  ]);

  await render('/admin-center/library/validation?site=asce&view=fields&pages=advisor-login');
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('When Advisor Login is in Start mode');
  expect(table.textContent).toContain('When Advisor Login is in Continue mode');
});

it('resolves a retired form transition workflow link to the shared rule', async () => {
  await render('/admin-center/library/rules?site=asce&table=rules&q=form-next-intermediate-step');
  const table = await waitForTable('Business rules');
  expect(table.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(table.textContent).toContain('Transition between application form pages');
});

it('shows the Membership and Eligibility order and effective Site branches with only a Site filter', async () => {
  await render('/admin-center/library/rules?site=asce&view=entry-eligibility&libraryTemplate=express&projectState=Future');
  expect(tab('Membership and Eligibility').getAttribute('aria-selected')).toBe('true');
  const view = () => container.querySelector('[aria-labelledby="entry-eligibility-paths"]')!;
  const steps = (id: string) => [...view().querySelectorAll(`[aria-labelledby="${id}"] ol > li`)].map(row => row.textContent);
  const values = () => view().querySelector('table[aria-label="Membership and Eligibility settings"]')!.textContent;
  expect(steps('membership-entry-and-submit')).toEqual([
    expect.stringContaining('Resolve the effective membership question'),
    'Stop inline for a disqualifying membership attestation',
    'Configure additional membership fields per site',
    'Collect member identity before saving and recovery',
    'Validate the form before saving or advancing',
    'Check Membership disqualification on submit',
    'Apply the configured save before continuing',
    'Start application autosave after successful Membership submission',
    expect.stringContaining('Continue to Eligibility'),
  ]);
  expect(view().querySelector('[aria-label="Initial save follow-up"] a[href*="membership-initial-autosave-email"]')).not.toBeNull();
  expect(steps('eligibility-participation-and-submit').slice(3)).toEqual([
    'Validate the form before saving or advancing',
    'Stop on a disqualifying answer',
    expect.stringContaining('check the selected value'),
    'Collect and check participating dependent details',
    'Decide which products each person is eligible for',
    'Apply the configured save before continuing',
    'Look up the applicant with the TPA on Next',
  ]);
  expect(values()).toContain('coverage-verification');
  expect(values()).toContain('member-id');
  expect(values()).toContain('Site assignment');
  const followUp = () => [...view().querySelectorAll('tbody tr')].find(row => row.textContent?.includes('Assigned Membership follow-up fields'))!;
  expect(followUp().textContent).toMatch(/member(?:ship)?\s*(?:id|number)/i);
  expect(values()).toContain('member-id');
  expect([...view().querySelectorAll('tbody tr')].filter(row => row.textContent?.includes('Applicant fields used for TPA lookup'))).toHaveLength(1);
  expect(view().querySelector('[aria-labelledby="entry-tpa-flow"]')?.textContent).toMatch(/Cancel or dismiss address → \d+\. Stay on Eligibility/);
  expect(view().querySelector('a[href*="--address-before-verification"]')).not.toBeNull();
  expect(view().querySelector('a[href*="--matched-member-verification"]')).not.toBeNull();
  expect(view().querySelector('[aria-labelledby="state-province-from-postal-code"] a[href*="--zip-derived-state"]')).not.toBeNull();
  expect(container.querySelectorAll('[role="combobox"]')).toHaveLength(1);
  expect(container.querySelector('table[aria-label="Express records"]')).toBeNull();
  await chooseSite('waepa');
  const selection = new URLSearchParams(location().split('?')[1]);
  expect(selection.get('site')).toBe('waepa');
  expect(selection.get('view')).toBe('entry-eligibility');
  expect(values()).toContain('membership-auto-approval');
  expect(values()).toContain('active-military');
  expect(values()).toContain('spouse-membership');
  await chooseSite('waepa-gi');
  expect(values()).toContain('membership-auto-approval');
  expect(values()).not.toContain('active-military');
  expect(values()).not.toContain('spouse-membership');
  expect([...view().querySelectorAll('tbody tr')].find(row => row.textContent?.includes('Membership question'))?.textContent).toContain('Global field definition');
  await chooseSite('csea');
  expect(values()).toContain('notice-only');
  expect(values()).toContain('Inherited global default');
  expect(values()).toContain('Only unmarried children are eligible for coverage.');
  const notice = [...view().querySelectorAll<HTMLAnchorElement>('table a')].find(link => link.textContent === 'Child section notice')!;
  expect(new URLSearchParams(notice.search).get('projectState')).toBe('All');
});

it('shows canonical Membership and Eligibility checks once and opens their effective configuration', async () => {
  await render('/admin-center/library/validation?site=asce&pages=membership&view=pages&projectState=Future&libraryTemplate=express');
  let table = await waitForTable('Validation');
  expect(table.querySelectorAll('tbody tr')).toHaveLength(3);
  expect(table.textContent).toContain('Change membership, Next');
  expect(table.textContent).toContain('From the effective Membership answer restrictions.');
  expect(table.textContent).not.toContain('Client is not AMA or WAEPA');
  expect(table.textContent).toContain('missing the required association parameter');
  expect(table.textContent).toContain('an Association that is not available for this Site');
  expect(container.querySelector('[aria-label="Validation filters"]')).toBeNull();
  await chooseSite('waepa');
  expect((await waitForTable('Validation')).querySelectorAll('tbody tr')).toHaveLength(3);
  expect(new URLSearchParams(location().split('?')[1]).has('libraryTemplate')).toBe(false);

  await render('/admin-center/library/validation?site=isitrust&pages=membership&view=fields&table=validation&q=membership&projectState=Future&libraryTemplate=express');
  table = await waitForTable('Validation');
  expect([...table.querySelectorAll('tbody tr')].some(row => Array.from(row.querySelectorAll<HTMLAnchorElement>('a')).some(link => new URLSearchParams(link.search).get('q') === 'membership') &&
    row.textContent?.includes('Select an available option'))).toBe(true);
  await click(table.querySelector<HTMLAnchorElement>('a[href*="/library/fields?"][href*="q=membership&"]')!);
  expect(location()).toContain('projectState=Current&libraryTemplate=all');
  expect((await waitForTable('Fields')).querySelector('tbody tr td')?.textContent).toBe('membership');

  await render('/admin-center/library/validation?site=asce&pages=membership&view=pages&projectState=Future&libraryTemplate=express');
  table = await waitForTable('Validation');
  await click(table.querySelector<HTMLAnchorElement>('a[href*="/library/pages?"]')!);
  expect(location()).toContain('projectState=Current&libraryTemplate=all');
  expect((await waitForTable('Pages')).querySelector('tbody tr')?.textContent).toContain('Membership');

  await render('/admin-center/library/validation?site=asce&pages=eligibility&view=pages');
  table = await waitForTable('Validation');
  expect(table.querySelectorAll('tbody tr')).toHaveLength(6);
  expect(table.textContent).toContain('Require an available product for an applying person');
  expect(table.textContent).not.toContain('{{contact}}');
  expect(table.querySelector('a[href*="q=applicantExperience.eligibleStates"]')).not.toBeNull();
  expect(table.textContent).not.toContain('zero-width space');

  await render('/admin-center/library/validation?site=asce&pages=eligibility&view=fields&table=validation&q=street-address');
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('Continue address');
  expect(table.textContent).toContain('before verification');

  await render('/admin-center/library/configurations?site=asce&view=applicants&table=configurationDefinitions&q=fieldCollections.children.maxItems');
  table = await waitForTable('Configurations');
  expect(table.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(table.textContent).toContain('Most children an applicant can add');
  expect(table.querySelector('a[href*="view=entry-eligibility"]')).not.toBeNull();
});

it('resolves retired Eligibility rule links to the canonical decisions', async () => {
  await render('/admin-center/library/rules?site=asce&table=rules&q=rule-eligibility-zip-can-derive-state-province');
  const table = await waitForTable('Business rules');
  expect(table.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(table.textContent).toContain('Derive state or province from location');
});

it('shows shared Coverage and Quote steps and effective product settings with Site as the only filter', async () => {
  await render('/admin-center/library/rules?site=asce&view=coverage-quote&libraryTemplate=express&projectState=Future');
  expect(tab('Coverage and Quote').getAttribute('aria-selected')).toBe('true');
  const view = () => container.querySelector('[aria-labelledby="coverage-quote-paths"]')!;
  const steps = (id: string) => [...view().querySelectorAll(`[aria-labelledby="${id}"] ol > li`)];
  const values = () => view().querySelector('table[aria-label="Coverage and Quote settings"]')!.textContent;
  expect(steps('coverage-page-stages').map(row => row.textContent)).toEqual([
    'Determine available coverage categories', 'Select questions for the selected coverage',
    'Reveal coverage products', 'Decide which products each person is eligible for',
    'Available coverage after verified TPA in-force amounts', 'Select products and configured amounts',
    'Show estimates for current elections', 'Validate and save Coverage on Next',
  ]);
  expect(steps('quote-estimate-path').map(row => row.textContent)).toEqual([
    'Open the Quote calculator from Home', 'Determine available coverage categories',
    'Select questions for the selected coverage', 'Reveal coverage products', 'Select products and configured amounts',
    'Show estimates for current elections', 'Carry quote choices into the application',
    expect.stringContaining('Closing the drawer'),
  ]);
  await click(steps('quote-estimate-path')[3].querySelector('button')!);
  expect(document.activeElement?.id).toBe('coverage-product-reveal');
  expect(steps('coverage-application-next-checks').map(row => row.textContent)).toEqual([
    'Validate the form before saving or advancing', 'Decide which products each person is eligible for',
    'Joint spouse application alert on Next', 'Validate product, applicant, amount and rider elections',
    'Combined Life maximum on Coverage Next', 'Apply the configured save before continuing',
    'Confirm a dependent-only Coverage selection',
  ]);
  expect(values()).toContain('$2,000,000');
  expect(values()).toContain('Deduct verified in-force coverage from available amounts');
  expect(view().querySelector('[aria-labelledby="quote-apply-carry-forward"] a[href*="--eligibility-already-known"]')).not.toBeNull();
  expect(view().querySelector('[aria-labelledby="coverage-application-next-checks"] a[href*="--dependent-only-confirmation"]')).not.toBeNull();
  expect(view().textContent).toContain('Single-page opens the embedded application');
  const product = view().querySelector<HTMLAnchorElement>('table[aria-label="Assigned products and questions by category"] a[href*="product=li-10yr"]')!;
  expect(new URLSearchParams(product.search).get('projectState')).toBe('All');
  expect(container.querySelectorAll('[role="combobox"]')).toHaveLength(1);
  expect(container.querySelector('table[aria-label="Express records"]')).toBeNull();

  const setting = (name: string) => [...view().querySelectorAll('tbody tr')].find(row => row.querySelector('td')?.textContent === name)?.querySelectorAll('td')[1].textContent;
  await chooseSite('ama');
  const selection = new URLSearchParams(location().split('?')[1]);
  expect(selection.get('view')).toBe('coverage-quote');
  expect(selection.get('site')).toBe('ama');
  expect(setting('Default estimated rate frequency')).toContain('annual');
  expect(setting('Show estimated rate frequency selector')).toContain('Yes');
  expect(setting('Show itemized product cost breakdown')).toContain('Yes');
  await chooseSite('ama-gi');
  expect(setting('Default estimated rate frequency')).toContain('annual');
  expect(setting('Show estimated rate frequency selector')).toContain('No');
  expect(setting('Home Quote entry')).toContain('Unavailable in the default Multi-page and Express Home layout');
  expect(setting('Home Quote entry')).toContain('Hero image');
  expect(setting('Deduct verified in-force coverage from available amounts')).toContain('Default · No');
});

it('shows one election check across Coverage and Quote and separates the action-specific checks', async () => {
  await render('/admin-center/library/validation?site=asce&view=pages&pages=coverage-quote&projectState=Future&libraryTemplate=express');
  let table = await waitForTable('Validation');
  const rows = [...table.querySelectorAll('tbody tr')];
  for (const name of ['Require an available product for an applying person', 'State must be eligible']) {
    expect(rows.filter(row => row.textContent?.includes(name))).toHaveLength(1);
  }
  const elected = rows.filter(row => row.textContent?.includes('Require an elected product'));
  expect(elected).toHaveLength(1);
  expect(elected[0].textContent).toContain('Coverage · Next, Quote · Apply');
  expect(table.textContent).toContain('Correct the applicable quote answers before Apply');
  expect(table.textContent).toContain('Check the combined Life maximum');
  expect(table.textContent).not.toContain('Select at least one benefit amount before continuing.');
  expect(container.querySelector('[aria-label="Validation filters"]')).toBeNull();
  await chooseSite('ama-gi');
  expect(new URLSearchParams(location().split('?')[1]).has('libraryTemplate')).toBe(false);

  await render('/admin-center/library/validation?site=asce&view=pages&pages=quote');
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('Quote · Apply');
  expect(table.textContent).not.toContain('Check the combined Life maximum');
  expect(table.textContent).not.toContain('Require a resolved underwriting decision');
  expect(table.textContent).not.toContain('Require the rider on a rider-only election');
  expect([...table.querySelectorAll('tbody > tr')].map(row => row.children[4].firstChild?.textContent?.replace(/Configuration values$/, ''))).toEqual([
    'Correct the applicable quote answers before Apply', 'Require an elected product', 'Require each elected product to remain available',
    'Require an applicant for each Coverage election', 'Check the product and applicant election', 'Require an allowed benefit amount',
    'Validate elected riders and their amounts', 'Validate waiting and benefit periods', 'State must be eligible',
  ]);

  await render('/admin-center/library/validation?site=asce&view=fields&pages=quote&table=validation&q=smoker');
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('See quote, Apply');
  await render('/admin-center/library/validation?site=asce&view=fields&pages=home&table=validation&q=birth-date&projectState=Future&libraryTemplate=express');
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('Home · Get quote, Standalone drawer · Apply');
  const definition = table.querySelector<HTMLAnchorElement>('a[href*="/fields?"]')!;
  expect(new URLSearchParams(definition.search).get('projectState')).toBe('Current');

  await render('/admin-center/library/configurations?site=asce&view=coverage&table=configurationDefinitions&q=coverage-deduct-inforce-amount');
  table = await waitForTable('Configurations');
  expect((table as HTMLTableElement).tBodies[0].rows).toHaveLength(1);
  expect(table.textContent).toContain('Default · No');
  expect(table.querySelector('a[href*="view=coverage-quote"]')).not.toBeNull();
});

it('redirects retired Quote reveal requirement links to the canonical record', async () => {
  await render('/admin-center/library/rules?site=asce&table=rules&q=rule-home-quote-tool-quote-reveal-mirrors-coverage-page-s-category-reveal');
  const table = await waitForTable('Business rules');
  expect(table.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(table.textContent).toContain('Open the Quote calculator from Home');
});

it('shows application details paths and effective policies with Site as the only filter', async () => {
  await render('/admin-center/library/rules?site=asce&view=application-details&projectState=Future&libraryTemplate=express');
  expect(tab('Profile, Contact and Beneficiary').getAttribute('aria-selected')).toBe('true');
  const view = () => container.querySelector('[aria-labelledby="application-details-paths"]')!;
  const setting = (page: string, name: string) => [...view().querySelectorAll(`table[aria-label="${page} settings"] tr`)]
    .find(row => row.querySelector('td')?.textContent === name)?.querySelectorAll('td')[1].textContent;
  const steps = (id: string) => [...view().querySelectorAll(`[aria-labelledby="${id}"] ol > li`)];
  const order = [...view().querySelectorAll('section > div > h3[tabindex]')].map(heading => heading.id);
  expect(order).toEqual(['beneficiary-intake-path', 'contact-details-path', 'profile-details-path', 'beneficiary-records-path', 'beneficiary-submit-checks']);
  expect(view().querySelector('[aria-labelledby="beneficiary-intake-path"]')?.textContent).toContain('Multi-page / Single-page intake');
  expect(steps('contact-details-path').slice(0, 5).map(step => step.textContent)).toEqual([
    'Preset empty Contact location values', 'Collect the member address for every application',
    'Show configured business and employer information', 'Copy the residential address into business address',
    'Collect spouse contact only for an applying spouse',
  ]);
  expect(steps('profile-details-path').slice(-4).map(step => step.textContent)).toEqual([
    'Validate the form before saving or advancing', 'Require a carrier for declared existing disability',
    'Apply the configured save before continuing', 'Use the shared advisor handoff before leaving Profile',
  ]);
  await click(steps('beneficiary-intake-path')[2].querySelector('button')!);
  expect(document.activeElement?.id).toBe('beneficiary-records-path');
  expect(setting('Profile', 'SSN requiredness')).toMatch(/Spouse.*Disability/);
  expect(setting('Profile', 'SSN requiredness')).toContain('Member · Required');
  expect(setting('Profile', 'Disability carrier record capacity')).toContain('1–10 companies');
  expect(view().querySelector('[aria-labelledby="profile-details-path"] a[href*="--disability-records"]')).not.toBeNull();
  expect(view().querySelector('[aria-labelledby="contact-details-path"] a[href*="--business-same-as-home"]')).not.toBeNull();
  const contactChecks = view().querySelector<HTMLAnchorElement>('[aria-labelledby="contact-details-path"] a[href*="/library/validation"]')!;
  expect(new URLSearchParams(contactChecks.search).get('view')).toBe('fields');
  expect(setting('Beneficiary', 'Collection mode')).toBe('Optional');
  expect(setting('Beneficiary', 'Capacity per product, adult and designation')).toBe('10 individuals or 1 trust');
  const express = view().querySelector('[aria-labelledby="express-beneficiary-path"]')!;
  expect(express.textContent).toContain('Validate Beneficiary on Next');
  expect(express.querySelector('a[href*="pages-beneficiary-whole-page--after-approval"]')).not.toBeNull();
  expect(view().querySelector('[aria-labelledby="beneficiary-records-path"] a[href*="--apply-to-other-coverages"]')).not.toBeNull();
  const deferred = express.querySelector<HTMLAnchorElement>('a[href*="q=express-beneficiary-collection"]')!;
  expect(new URLSearchParams(deferred.search).get('q')).toBe('express-beneficiary-collection');
  expect(new URLSearchParams(deferred.search).get('table')).toBe('express-records');
  expect(express.querySelector('a[href*="/library/validation"][href*="libraryTemplate=express"]')).not.toBeNull();
  expect(container.querySelectorAll('[role="combobox"]')).toHaveLength(1);
  expect(container.querySelector('table[aria-label="Express records"]')).toBeNull();

  await chooseSite('waepa');
  const selection = new URLSearchParams(location().split('?')[1]);
  expect(selection.get('site')).toBe('waepa');
  expect(selection.get('view')).toBe('application-details');
  expect(setting('Contact', 'Products that automatically enable Contact business information')).toContain('Short-Term Disability');
  expect(setting('Contact', 'Hide correspondence choice on Contact')).toContain('Yes');
  expect(setting('Profile', 'Financial questionnaire')).toContain('More than $5,000');
  await chooseSite('ama-gi');
  expect(setting('Profile', 'Show physician information')).toContain('No');
  expect(setting('Profile', 'Show other coverage information')).toContain('No');
  await chooseSite('avmalifetrust');
  expect(setting('Beneficiary', 'Product and Association exceptions')).toContain('Basic Protection Package · Member · Collect');
});

it('links Profile and Contact to their effective validation actions with Site as the only filter', async () => {
  const filters = () => [...container.querySelectorAll('[role="combobox"]')].filter(input => !input.closest('.MuiTablePagination-root'));
  await render('/admin-center/library/validation?site=asce&pages=profile&view=pages&projectState=Future&libraryTemplate=express');
  let table = await waitForTable('Validation');
  expect([...table.querySelectorAll('tbody tr')].map(row => row.children[4].textContent)).toEqual([
    'Require the minimum number of disability carriers', 'Validate participating repeated entries on submissionProfile carrier collection values',
  ]);
  expect(table.textContent).toContain('Eligibility · Next, Profile · Next');
  expect(table.textContent).not.toContain('{applicant}');
  expect(table.textContent).not.toContain('{{label}}');
  expect(filters()).toHaveLength(1);
  await chooseSite('waepa');
  expect(new URLSearchParams(location().split('?')[1]).has('libraryTemplate')).toBe(false);
  await chooseSite('ama-gi');
  expect(container.textContent).toContain('The carrier collection is inactive on this Site.');
  expect((await waitForTable('Validation')).textContent).not.toContain('Profile · Next');

  await render('/admin-center/library/validation?site=asce&pages=profile&view=fields&table=validation&q=di-company-name');
  table = await waitForTable('Validation');
  expect(table.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(table.textContent).toContain('Save company, Next');
  expect(table.textContent).toContain('Member and Spouse');
  await chooseSite('ama-gi');
  expect((await waitForTable('Validation')).textContent).not.toContain('Save company');

  await render('/admin-center/library/validation?site=asce&pages=contact&view=pages&table=validation&q=business-zip-code');
  table = await waitForTable('Validation');
  expect(tab('Field errors').getAttribute('aria-selected')).toBe('true');
  expect(table.textContent).toContain('Business correspondence');
  expect(table.textContent).toContain('Next');
  expect(table.textContent).toContain('US ZIP (5 or 9 digits) or Canadian postal code');
  await chooseSite('waepa');
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('an eligible election opens the business address');
  expect(table.textContent).not.toContain('Business correspondence');
  await chooseSite('ama-gi');
  table = await waitForTable('Validation');
  expect(table.textContent).not.toContain('Business correspondence');
  expect(filters()).toHaveLength(1);
});

it('keeps the shared Beneficiary record and validation rules available for Express after approval', async () => {
  await render('/admin-center/library/rules?site=asce&projectState=Future&libraryTemplate=express&table=rules&pages=beneficiary&q=beneficiary-records-path');
  expect((await waitForTable('Business rules')).textContent).toContain('Add, edit or copy beneficiary records');
  await render('/admin-center/library/rules?site=asce&projectState=Future&libraryTemplate=express&table=rules&pages=beneficiary&q=beneficiary-intake-path');
  expect((await waitForTable('Business rules')).textContent).not.toContain('Collect Beneficiary during intake');
  await render('/admin-center/library/validation?site=asce&projectState=Future&libraryTemplate=express&view=pages&table=validation&pages=beneficiary');
  const table = await waitForTable('Validation');
  expect(table.textContent).toContain('Validate beneficiary allocations');
  expect(table.textContent).not.toContain('Individual beneficiary shares must be positive and total no more than 100%');
  expect(table.querySelector('a[href*="q=express-beneficiary-collection"]')).not.toBeNull();
  const checks = [...table.querySelectorAll('tbody tr')];
  const capacity = checks.filter(row => row.textContent?.includes('Enforce beneficiary record limits'));
  expect(capacity).toHaveLength(1);
  expect(capacity[0].textContent).toContain('Save beneficiary, Apply beneficiary, Next');
  const contingent = checks.filter(row => row.textContent?.includes('Require a Primary before saving a Contingent beneficiary'));
  expect(contingent).toHaveLength(1);
  expect(contingent[0].textContent).toContain('Edit beneficiary, Save beneficiary, Apply beneficiary');
  expect(table.textContent).toContain('Keep an individual share within the remaining allocation');
  expect(table.textContent).toContain('Multi-page');
  expect(table.textContent).toContain('Single-page');
  expect(container.querySelector('[aria-label="Validation filters"]')).toBeNull();
  await click(tab('Field errors'));
  expect((await waitForTable('Validation')).textContent).toContain('When an individual record participates');
  expect(new URLSearchParams(location().split('?')[1]).has('libraryTemplate')).toBe(false);
});

it('resolves retired Contact employment links to the shared business rule', async () => {
  await render('/admin-center/library/rules?site=asce&table=rules&q=contact-member-employment');
  const table = await waitForTable('Business rules');
  expect(table.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(table.textContent).toContain('Show configured business and employer information');
});

it('shows the ordered Health paths and effective underwriting with Site as the only filter', async () => {
  await render('/admin-center/library/rules?site=all&view=health-underwriting&projectState=Future&libraryTemplate=express');
  expect(tab('Health and Underwriting').getAttribute('aria-selected')).toBe('true');
  const view = () => container.querySelector('[aria-labelledby="health-underwriting-paths"]')!;
  const pageRows = () => [...view().querySelectorAll('table[aria-label="Health page order"] tbody tr')];
  const page = (label: string) => pageRows().find(row => row.querySelector('th')?.textContent === label)!;
  expect(pageRows().map(row => row.querySelector('th')?.textContent)).toEqual(['SI', 'TELE', 'QuickDecision℠', 'DI SUPP', 'CIR']);
  const steps = (id: string) => [...view().querySelectorAll(`[aria-labelledby="${id}"] ol > li`)].map(step => step.textContent);
  expect(steps('health-underwriting-intake').slice(0, 3)).toEqual([
    'Resolve the underwriting pathway for each election', 'Resolve Health participation for each adult',
    'Review the application and save consent',
  ]);
  expect(steps('health-online-questionnaire-path').slice(0, 5)).toEqual([
    'Resolve the applicable questionnaire and question order', "Collect each adult's active answers and follow-up details",
    'Validate the form before saving or advancing', 'Validate active answers and saved follow-up records',
    'Apply the configured save before continuing',
  ]);
  expect(steps('express-underwriting-path')[0]).toContain('the TPA reviews the case');
  expect(steps('express-underwriting-path')[1]).toContain('confirms approval or decline');
  expect(view().querySelector('a[href*="flow=express"]')).not.toBeNull();
  expect(view().querySelector('a[href*="q=health-detail-record-limits"]')).not.toBeNull();
  expect(page('QuickDecision℠').querySelector('a[href*="--processing"]')).not.toBeNull();
  expect(page('TELE').querySelector('a[href*="--critical-illness-questionnaire"]')).not.toBeNull();
  expect(container.querySelectorAll('[role="combobox"]')).toHaveLength(1);
  expect(container.querySelector('table[aria-label="Express records"]')).toBeNull();

  await chooseSite('abe');
  expect(page('CIR').textContent).toContain('Disabled for this Site');
  expect(page('QuickDecision℠').textContent).toMatch(/configured prototype screens?/);
  expect(page('TELE').querySelector('a[href*="pages=health-tele"]')?.textContent).toBe('Page validations');
  expect(page('TELE').querySelector('a[href*="view=fields"]')?.textContent).toBe('Field and detail checks');
  await chooseSite('aafpins');
  const selection = new URLSearchParams(location().split('?')[1]);
  expect(selection.get('view')).toBe('health-underwriting');
  expect(selection.get('site')).toBe('aafpins');
  const underwriting = () => view().querySelector('table[aria-label="Effective underwriting by product"]')!;
  const disability = [...underwriting().querySelectorAll('tbody tr')].find(row => row.querySelector('th a')?.textContent === 'Disability Income Insurance')!;
  expect(disability.textContent).toContain('Full-underwriting Disability uses TELE when the same adult elects QuickDecision Life');
  expect(disability.textContent).toContain('DI SUPP');
  await chooseSite('nso');
  expect(page('DI SUPP').querySelector('details summary')).not.toBeNull();
});

it('shows each shared Health validation once and exposes both Save and Next detail field checks', async () => {
  await render('/admin-center/library/validation?site=all&view=pages&pages=health-underwriting&projectState=Future&libraryTemplate=express');
  let table = await waitForTable('Validation');
  const rows = [...table.querySelectorAll('tbody tr')];
  expect(rows.filter(row => row.textContent?.includes('Require a record when repeated details open'))).toHaveLength(1);
  expect(rows.filter(row => row.textContent?.includes('Require valid saved Health detail records'))).toHaveLength(1);
  expect(rows.find(row => row.textContent?.includes('Require a record when repeated details open'))?.textContent).toContain('SI / TELE / DI SUPP / CIR');
  expect(rows.find(row => row.textContent?.includes('Enforce the configured detail record limit'))?.textContent).toContain('SI / TELE / DI SUPP');
  expect(table.textContent).not.toContain('{{label}}');
  expect(container.querySelector('[aria-label="Validation filters"]')).toBeNull();
  await chooseSite('abe');
  expect(new URLSearchParams(location().split('?')[1]).has('libraryTemplate')).toBe(false);
  table = await waitForTable('Validation');
  expect(table.textContent).not.toContain('Show the CIR load alert');

  await render('/admin-center/library/validation?site=aafpins&view=fields&pages=health-tele&table=validation&q=health-li-detail-onset');
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('Save details, Next');
  expect(table.textContent).toContain('When a default Yes answer opens repeated details');
  await render('/admin-center/library/validation?site=all&view=fields&pages=health-tele&table=validation&q=health-li-q1-spouse');
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('When the adult uses the default questionnaire');
  expect(table.querySelector('a[href*="q=health-li-q1-spouse"]')).not.toBeNull();
  await render('/admin-center/library/validation?site=isitrust&view=fields&pages=health-tele&table=validation&q=health-source-detail-month');
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('TELE · Next ·');
  expect(table.textContent).toContain('TELE · Save details and Next ·');
  await render('/admin-center/library/validation?site=asce&view=pages&pages=health-qd');
  expect((await waitForTable('Validation')).textContent).not.toContain('Save details');
  expect(container.textContent).toContain('The provider owns QuickDecision questionnaire validation.');

  await render('/admin-center/library/configurations?site=asce&view=portal&table=configurationDefinitions&q=health-detail-record-limits');
  table = await waitForTable('Configurations');
  expect((table as HTMLTableElement).tBodies[0].rows).toHaveLength(1);
  expect(table.textContent).toContain('Up to 10 records per question and adult');
  expect(table.querySelector('a[href*="view=health-underwriting"]')).not.toBeNull();
});

it('resolves retired Health detail links to the shared active answer rule', async () => {
  await render('/admin-center/library/rules?site=asce&table=rules&q=rule-health-yes-no-with-inline-dynamiclist');
  const table = await waitForTable('Business rules');
  expect(table.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(table.textContent).toContain("Collect each adult's active answers and follow-up details");
});

it('shows ordered Review through Receipt paths and effective Site settings with only Site as a filter', async () => {
  await render('/admin-center/library/rules?site=asce&view=submission&projectState=Future&libraryTemplate=express');
  expect(tab('Review, Payment, DocuSign and Receipt').getAttribute('aria-selected')).toBe('true');
  const view = () => container.querySelector('[aria-labelledby="submission-paths"]')!;
  const steps = (id: string) => [...view().querySelectorAll(`[aria-labelledby="${id}"] ol > li`)].map(step => step.textContent);
  const setting = (page: string, name: string) => [...view().querySelectorAll(`table[aria-label="${page} settings"] tbody tr`)]
    .find(row => row.querySelector('td')?.textContent === name)?.querySelectorAll('td');
  expect([...view().querySelectorAll('h3[tabindex]')].map(heading => heading.id)).toEqual([
    'review-and-consent-path', 'payment-intake-path', 'payment-entry-and-validation', 'sign-and-submit-path', 'receipt-after-submission',
  ]);
  expect(steps('review-and-consent-path').slice(-4)).toEqual([
    'Validate the form before saving or advancing',
    'Revalidate Coverage and the active Review policy on Next',
    'Apply the configured save before continuing',
    expect.stringContaining('After the save'),
  ]);
  expect(view().querySelector('[aria-labelledby="payment-intake-path"]')?.textContent).toContain('Multi-page / Single-page intake');
  expect(steps('payment-intake-path')).toEqual([
    'Resolve Payment page participation', 'Apply effective Payment rules and validate the active answers',
    'Apply the configured save before continuing', 'Collect payment details before signing',
  ]);
  expect(steps('sign-and-submit-path').slice(-4, -1)).toEqual([
    'Require verified signing evidence', 'Submit after all required signatures are complete', 'Confirm submission with the applicant’s product decisions',
  ]);
  expect(steps('receipt-after-submission')).not.toContain('Confirm submission with the applicant’s product decisions');
  expect(steps('express-payment-path')[0]).toContain('continues to DocuSign');
  expect(view().querySelector('[aria-labelledby="express-payment-path"] a[href*="pages-payment-whole-page--after-approval"]')).not.toBeNull();
  expect(view().querySelector('[aria-labelledby="payment-entry-and-validation"] a[href*="--locked-frequency"]')).not.toBeNull();
  expect(view().querySelector('a[href*="pages=payment"][href*="libraryTemplate=express"]')).not.toBeNull();
  expect(container.querySelectorAll('[role="combobox"]')).toHaveLength(1);
  expect(container.querySelector('table[aria-label="Express records"]')).toBeNull();

  expect(setting('Payment', 'Collection mode')?.[1].textContent).toBe('Optional');
  expect(setting('Payment', 'Payment notes')?.[1].textContent).toContain('Ontario and Manitoba');
  expect(setting('Review', 'Medical authorization')?.[1].textContent).toContain('Product-based underwriting flag');
  expect(setting('Review', 'Legal section presentation')?.[1].textContent).toContain('240 px scrollable viewport');
  expect(setting('DocuSign', 'Signing preview screens')?.[1].textContent).toContain('Configured image');
  expect(setting('DocuSign', 'Signing preview screens')?.[2].textContent).toContain('sites/asce/configurations/prototype-handoffs.json');
  expect(view().querySelector('[aria-labelledby="review-and-consent-path"] a[href*="view=fields"][href*="pages=review"]')).not.toBeNull();
  expect(view().querySelector('[aria-labelledby="sign-and-submit-path"] a[href*="--site-assigned-screen"]')).not.toBeNull();
  expect(view().querySelector('[aria-labelledby="receipt-after-submission"] a[href*="--missing-result"]')).not.toBeNull();
  await chooseSite('avmalifetrustgrad');
  expect(setting('Payment', 'Use one payment method for all collecting products')?.[1].textContent).toContain('Yes');
  expect(setting('Payment', 'Use one payment frequency for all collecting products')?.[1].textContent).toContain('Yes');
  await chooseSite('csea');
  expect(setting('Payment', 'Collection mode')?.[1].textContent).toBe('Required');
  expect(view().querySelector('table[aria-label="Effective payment by product"]')?.textContent).toContain('No collection');
  expect(setting('Review', 'Fraud notice')?.[1].textContent).not.toContain('Jurisdiction-specific wording');
  await chooseSite('ama-gi');
  expect(setting('Payment', 'Collection mode')?.[1].textContent).toBe('Not used');
  expect(setting('DocuSign', 'Signing preview screens')?.[1].textContent).toContain('Placeholder');
  expect(setting('DocuSign', 'Signing preview screens')?.[2].textContent).toBe('Global preview settings');
  expect(new URLSearchParams(location().split('?')[1]).get('view')).toBe('submission');
});

it('links Express to the shared Payment form rules and excludes intake-only Payment paths', async () => {
  await render('/admin-center/library/rules?site=asce&view=submission');
  const express = container.querySelector('[aria-labelledby="express-payment-path"]')!;
  await click(express.querySelector<HTMLAnchorElement>('a[href*="q=payment-entry-and-validation"]')!);
  expect((await waitForTable('Business rules')).textContent).toContain('Apply effective Payment rules and validate the active answers');
  await render('/admin-center/library/rules?site=asce&projectState=Future&libraryTemplate=express&table=rules&pages=payment&q=payment-intake-path');
  expect((await waitForTable('Business rules')).textContent).not.toContain('Collect Payment before signing');
  await render('/admin-center/library/validation?site=ama&view=pages&table=validation&pages=review');
  const validation = await waitForTable('Validation');
  expect([...validation.querySelectorAll('tbody tr')].filter(row => row.textContent?.includes('Review requires a resolved consent opening'))).toHaveLength(1);
  expect(validation.textContent).not.toContain('Applicant type must resolve the applicable consent before continuing.');
});

it('shows Review rechecks once with effective legal fields and distinct DocuSign and Receipt actions', async () => {
  await render('/admin-center/library/validation?site=ama&view=pages&pages=review&projectState=Future&libraryTemplate=express');
  let table = await waitForTable('Validation');
  const order = [...table.querySelectorAll('tbody tr')].map(row => row.children[4].textContent);
  expect(order.filter(name => name === 'Require an elected product')).toHaveLength(1);
  expect(order.indexOf('Check the combined Life maximum')).toBeLessThan(order.indexOf('Review requires residence to resolve the fraud notice'));
  expect(order.at(-1)).toBe('Review requires a resolved consent opening');
  expect(table.textContent).toContain('Coverage · Next, Quote · Apply, Review · Next');
  expect(table.textContent).not.toContain('Highlight a missing Coverage category');
  expect(table.textContent).not.toContain('Require an available product for an applying person');
  expect(container.querySelector('[aria-label="Validation filters"]')).toBeNull();
  await chooseSite('asce');
  expect((await waitForTable('Validation')).textContent).not.toContain('Review requires a resolved consent opening');
  await chooseSite('abe');
  expect(new URLSearchParams(location().split('?')[1]).has('libraryTemplate')).toBe(false);

  await render('/admin-center/library/validation?site=abe&view=fields&pages=review&table=validation&q=dividend-acknowledgement');
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('Assignment of Dividends to ABE');
  expect(table.textContent).toContain('Next');
  await chooseSite('asce');
  expect((await waitForTable('Validation')).textContent).toContain('No validation found');
  await render('/admin-center/library/validation?site=asce&view=fields&pages=review&table=validation&q=review-spouse-consent');
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('When the spouse has a participating election');

  await render('/admin-center/library/validation?site=asce&view=fields&pages=docusign&projectState=Future&libraryTemplate=express');
  expect(tab('Workflow checks').getAttribute('aria-selected')).toBe('true');
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('Open signing');
  expect(table.textContent).toContain('Complete signing');
  expect(container.querySelector('a[href*="q=signing-evidence-integrity"]')).not.toBeNull();
  const pageLink = table.querySelector<HTMLAnchorElement>('a[href*="/library/pages"][href*="q=docusign"]')!;
  expect(new URLSearchParams(pageLink.search).get('projectState')).toBe('Current');

  await render('/admin-center/library/validation?site=asce&view=pages&pages=receipt');
  table = await waitForTable('Validation');
  expect(table.textContent).toContain('Open receipt');
  expect(table.textContent).toContain('Download document');
  expect(table.textContent).toContain('An explicit Database unavailable result remains an underwriting outcome.');
});

it('keeps shared and Current rule destinations reachable from an Express bookmark', async () => {
  const scope = 'projectState=Future&libraryTemplate=express';
  await render(`/admin-center/library/rules?site=asce&view=submission&${scope}`);
  const payment = container.querySelector<HTMLAnchorElement>('[aria-labelledby="payment-intake-path"] a[href*="q=payment-product-participation"]')!;
  await click(payment);
  const rule = await waitForTable('Business rules');
  expect(rule.textContent).toContain('Resolve Payment page participation');
  expect(rule.textContent).not.toContain('Express after approval');
  expect(container.querySelector('[aria-label="Business rules filters"]')).toBeNull();

  await render('/admin-center/library/rules?site=asce&table=rules&templates=Express&q=payment-entry-and-validation');
  const deferred = (await waitForTable('Business rules')).querySelector<HTMLAnchorElement>('a[href*="q=express-payment-collection"]')!;
  expect(new URLSearchParams(deferred.search).get('libraryTemplate')).toBe('express');
  expect(deferred.textContent).toBe('Payment after approval');

  await render(`/admin-center/library/rules?site=asce&view=resume&${scope}`);
  const flow = [...container.querySelectorAll<HTMLAnchorElement>('[aria-labelledby="resume-paths"] a')]
    .find(link => link.textContent === 'Open the Resume flow diagram')!;
  expect(new URL(flow.href).searchParams.get('projectState')).toBe('All');
  await click(flow);
  await vi.waitFor(() => expect(container.querySelector('#flow-panel-resume')?.textContent).toContain('Ordered Resume paths'), { timeout: 10000 });
  await click(container.querySelector<HTMLAnchorElement>('#flow-panel-resume a[href*="view=resume"]')!);
  await vi.waitFor(() => expect(container.querySelector('[aria-labelledby="resume-paths"]')).not.toBeNull(), { timeout: 10000 });
  const notice = container.querySelector<HTMLAnchorElement>('a[href*="q=advisor-deletion-notifications"]')!;
  await click(notice);
  expect((await waitForTable('Business rules')).textContent).toContain('Notify only the advisor when an advisor-prepared application is deleted');
  expect(new URLSearchParams(location().split('?')[1]).has('libraryTemplate')).toBe(false);
});

it('drops an obsolete row Site filter when the Library Site changes', async () => {
  await render('/admin-center/library/rules?site=asce&table=rules&q=effective-site-configuration-resolution&filter.site=asce');
  await chooseSite('ama');
  expect(new URLSearchParams(location().split('?')[1]).has('filter.site')).toBe(false);
  expect((await waitForTable('Business rules')).textContent).toContain('Resolve an effective Site from shared definitions and configured values');
});

it("opens Filing with ASCE screenshots and keeps the gallery scoped to the selected Site", async () => {
  await render('/admin-center/filing', h(AdminCenterShell), '/admin-center/filing');
  expect(container.querySelector('a[aria-label="Filing"][href="/admin-center/filing"]')).not.toBeNull();

  await render('/admin-center/filing', h(FilingWorkspace), '/admin-center/filing');
  expect(container.querySelector<HTMLInputElement>('[role="combobox"]')?.value).toBe('asce');
  const download = container.querySelector<HTMLButtonElement>('[aria-label="Site scope selector"] button.MuiButton-root')!;
  expect(download.textContent).toBe('Download ZIP');
  expect(download.disabled).toBe(false);
  const membership = container.querySelector('[aria-labelledby="filing-membership"]');
  expect(membership?.querySelectorAll('img')).toHaveLength(2);
  await click(membership!.querySelector<HTMLElement>('button[aria-label="View Membership · Filled example"]')!);
  expect(document.querySelector('[role="dialog"] img')?.getAttribute('alt')).toBe('Membership · Filled example');
  await click(document.querySelector<HTMLElement>('button[aria-label="Close screenshot"]')!);

  await chooseSite('abe');
  expect(location()).toBe('/admin-center/filing?site=abe');
  expect(container.querySelector<HTMLButtonElement>('[aria-label="Site scope selector"] button.MuiButton-root')?.disabled).toBe(false);
  const abeMembership = container.querySelectorAll('[aria-labelledby="filing-membership"] img');
  expect(abeMembership).toHaveLength(2);
  expect([...abeMembership].every(image => image.getAttribute('src')?.includes('/abe/membership/'))).toBe(true);
});

it("keeps Filing's default Site within an account manager's scope", async () => {
  const user = { id: 'manager', email: 'manager@example.com', displayName: 'Account manager', roleKey: 'account-manager' as const, siteKeys: ['abe'] };
  await render('/admin-center/filing?site=asce', h(PortalUserContext.Provider, { value: user }, h(FilingWorkspace)), '/admin-center/filing');
  expect(container.textContent).toContain('Choose a Site to view its screenshots.');
  expect(container.querySelector<HTMLButtonElement>('[aria-label="Site scope selector"] button.MuiButton-root')?.disabled).toBe(true);
  expect(readLibraryCatalog).not.toHaveBeenCalled();
  await click(container.querySelector<HTMLElement>('button[aria-label="Open"]')!);
  expect([...document.querySelectorAll('[role="option"]')].map(option => option.textContent)).toEqual(['abe']);
});

it("shows the same TPA and Site keys in Filing as in the Library", async () => {
  await render('/admin-center/filing?site=ama', h(FilingWorkspace), '/admin-center/filing');
  expect(container.querySelector<HTMLInputElement>('[role="combobox"]')?.value).toBe('ama');
  await click(container.querySelector<HTMLElement>('button[aria-label="Open"]')!);
  const group = document.querySelector('[role="listbox"] [role="group"][aria-label="AMAI"]')!;
  expect([...group.querySelectorAll('[role="option"]')].map(option => option.textContent)).toEqual(['ama', 'ama-gi']);
});

it("downloads only the account manager's visible Filing Sites in the all-sites ZIP", async () => {
  const user = { id: 'manager', email: 'manager@example.com', displayName: 'Account manager', roleKey: 'account-manager' as const, siteKeys: ['abe', 'nso'] };
  const createObjectURL = vi.fn<(blob: Blob) => string>().mockReturnValue('blob:filing-test');
  vi.stubGlobal('URL', class extends URL { static createObjectURL = createObjectURL; static revokeObjectURL = vi.fn(); });
  vi.stubGlobal('Blob', NodeBlob);
  vi.stubGlobal('fetch', vi.fn(async () => new Response('image', { headers: { 'Content-Type': 'image/webp' } })));
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 1, height: 1, close: vi.fn() })));
  const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
  const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(new Blob(['png'])));
  const clickLink = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  try {
    await render('/admin-center/filing?site=asce', h(PortalUserContext.Provider, { value: user }, h(FilingWorkspace)), '/admin-center/filing');
    const downloadAll = [...container.querySelectorAll('button')].find(button => button.textContent === 'Download All Sites')!;
    expect(downloadAll.disabled).toBe(false);
    await act(async () => {
      downloadAll.click();
      await vi.waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
    });
    expect(readLibraryCatalog).toHaveBeenNthCalledWith(1, 'abe');
    expect(readLibraryCatalog).toHaveBeenNthCalledWith(2, 'nso');
    expect(readLibraryCatalog).toHaveBeenCalledTimes(2);
    expect((clickLink.mock.contexts[0] as HTMLAnchorElement)?.download).toBe('all-sites-filing-screenshots.zip');
    const combined = unzipSync(new Uint8Array(await createObjectURL.mock.calls[0][0].arrayBuffer()));
    expect(Object.keys(combined)).toEqual(['abe-filing-screenshots.zip', 'nso-filing-screenshots.zip']);
    expect(Object.keys(unzipSync(combined['abe-filing-screenshots.zip'])).slice(0, 2)).toEqual(['01-home-unfilled.png', '02-home-filled.png']);
  } finally {
    context.mockRestore();
    toBlob.mockRestore();
    clickLink.mockRestore();
  }
});


describe("stored Portal Library navigation", () => {
  it('shows scoped atomic rule coverage separately from the business rule catalog', async () => {
    await render('/admin-center/library/coverage-review?site=ama');
    const table = container.querySelector('table[aria-label="Rule coverage review"]')!;
    expect(table).not.toBeNull();
    expect(table.textContent).toContain('Applicant type restricts available coverage categories');
    expect(table.textContent).toContain('Verified for this requirement');
    expect(table.textContent).not.toContain('GI employer and employment start date');
    expect(tab('Rules').getAttribute('aria-selected')).toBe('true');
    expect(tab('Rule coverage review').getAttribute('aria-selected')).toBe('true');
    expect(location()).toBe('/admin-center/library/rules?site=ama&view=review');
  });
  it('opens the selected Single-page preview and follows a page into its shared rules', async () => {
    await render('/admin-center/library/pages?site=csea&libraryTemplate=single&table=pages&q=coverage');
    const table = container.querySelector('table[aria-label="Pages"]')!;
    const row = [...table.querySelectorAll('tbody tr')].find(row => row.cells[0].textContent === 'Coverage')!;
    expect(new URL(row.querySelector<HTMLAnchorElement>('a')!.href).searchParams.get('template')).toBe('single');
    await click(row.querySelector<HTMLElement>('a[href*="/library/rules?"]')!);
    const rules = container.querySelector('table[aria-label="Business rules"]')!;
    expect(location()).toContain('libraryTemplate=single&pages=coverage');
    expect(rules.textContent).toContain('Use question and product stages on the Coverage page');
  });
  it.each(['All', 'Future'])('links Express collection in %s to the same Site and global setting', async projectState => {
    await render(`/admin-center/library/pages?site=asce&projectState=${projectState}&libraryTemplate=express&table=express-records&q=express-payment-collection`);
    const table = container.querySelector('table[aria-label="Express records"]')!;
    const row = [...table.querySelectorAll('tbody tr')].find(row => row.textContent?.includes('Payment after approval'))!;
    expect(row.textContent).toContain('Optional');
    await click(row.querySelector<HTMLElement>('a')!);
    const setting = container.querySelector('table[aria-label="Configurations"] tbody')!;
    expect(location()).toContain('projectState=All&libraryTemplate=express');
    expect(setting.querySelectorAll('tr')).toHaveLength(1);
    expect(setting.textContent).toContain('Payment collection');
    expect(setting.textContent).toContain('Optional');
    expect(setting.textContent).not.toContain('Default: Required');
    expect(setting.textContent).toContain('Site assignment');
    expect(setting.textContent).toContain('Global template');
    await chooseSite('asce-gi');
    expect(location()).toContain('q=pages.requirements.payment');
    expect(container.querySelector('table[aria-label="Configurations"] tbody')?.textContent).toContain('Not used');
    await chooseSite('all');
    expect((await waitForTable('Configurations')).textContent).toContain('Default: Required');
  });
  it('opens the shared Express Payment form from Future-only scope', async () => {
    await render('/admin-center/library/forms?site=asce&projectState=Future');
    const table = await waitForTable('Forms');
    const row = [...table.querySelectorAll('tbody tr')].find(row => row.querySelector('td')?.textContent === 'Payment')!;
    expect(row.textContent).toContain('Payment after approval');
    await click([...row.querySelectorAll<HTMLElement>('a')].find(link => link.textContent === 'Payment intake')!);
    expect((await waitForTable('Pages')).textContent).toContain('Payment');
    await render('/admin-center/library/forms?site=asce&projectState=Future&libraryTemplate=express&table=express-records&q=express-payment-form');
    await click((await waitForTable('Express records')).querySelector<HTMLElement>('a[href*="q=payment"]')!);
    const forms = container.querySelector('table[aria-label="Forms"] tbody')!;
    expect(location()).toContain('projectState=All&libraryTemplate=express');
    const payment = [...forms.querySelectorAll('tr')].filter(row => row.cells[0].textContent === 'Payment');
    expect(payment).toHaveLength(1);
    expect(payment[0].textContent).toContain('Current / Future');
    await click(payment[0].querySelector<HTMLElement>('a')!);
    const expressPages = container.querySelector('table[aria-label="Express records"] tbody')!;
    expect(expressPages.querySelectorAll('tr')).toHaveLength(1);
    expect(expressPages.textContent).toContain('Payment after approval');
  });
  it('includes executable routing in page-scoped Business rules for its applicable intake', async () => {
    await render('/admin-center/library/rules?site=asce&libraryTemplate=multi&pages=beneficiary&q=rule-application-flow-beneficiary-routing');
    expect(container.querySelector('table[aria-label="Business rules"] tbody')?.textContent).toContain('Executable routing rule');
    await render('/admin-center/library/rules?site=asce&projectState=All&libraryTemplate=express&pages=beneficiary&q=rule-application-flow-beneficiary-routing');
    expect(container.querySelector('table[aria-label="Business rules"] tbody')?.textContent).not.toContain('Executable routing rule');
  });
  it('links shared Beneficiary rules to the Express post-approval page', async () => {
    await render('/admin-center/library/rules?site=asce&projectState=All&libraryTemplate=express&pages=beneficiary&q=beneficiary-individual-allocation');
    const table = await waitForTable('Business rules');
    expect(table.textContent).toContain('exactly 100%');
    expect(table.querySelector('a[href*="q=express-beneficiary-collection"]')?.textContent).toBe('Beneficiary after approval');
    expect(container.querySelector('[aria-label="Business rules filters"]')).toBeNull();
  });
  it('keeps Coverage easy to reach and groups calculations with business rules', async () => {
    await render('/admin-center/library/rules?site=asce');
    expect(tab('Rules').getAttribute('aria-selected')).toBe('true');
    expect(tab('Coverage')).toBeDefined();
    expect(tab('Formulas')).toBeUndefined();
    expect(tab('Patterns')).toBeUndefined();
    expect(tab('Flags')).toBeUndefined();
    expect(tab('Products & riders')).toBeUndefined();
    await click([...container.querySelectorAll<HTMLElement>('button[aria-controls^="ruleSection-"]')].find(button => button.textContent === 'Navigation and layout')!);
    expect((await waitForTable('Business rules')).textContent).not.toContain('Stored policy');
    await click(tab('Configurations'));
    await click(tab('URL parameters'));
    const table = container.querySelector('table[aria-label="URL parameters"]')!;
    expect(table.textContent).toContain('Values and examples');
    expect(table.textContent).toContain('No site assignment recorded');
    expect(container.querySelectorAll('table')).toHaveLength(1);
  });
  it('keeps foundation references and exposes the Storybook component reference in Library', async () => {
    await render('/admin-center/library/themes?site=asce');
    expect(container.querySelector('a[href*="foundations-typography--headings"]')).not.toBeNull();
    expect(container.querySelector('a[href*="foundations-icons--icons"]')).not.toBeNull();
    await render('/admin-center/library/accessibility?site=asce');
    expect(container.querySelector('table[aria-label="Accessibility concerns"]')).not.toBeNull();
    expect(container.querySelector('a[href*="guidelines-accessibility"]')).toBeNull();
    await render('/admin-center/library/components?site=asce');
    expect(tab('Components').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('table[aria-label="Components"]')).not.toBeNull();
  });
  it("retains the AA target and shows scoped concerns with official tooling links", async () => {
    await render('/admin-center/library/accessibility?site=waepa-gi');
    expect(tab('Accessibility').getAttribute('aria-selected')).toBe('true');
    expect(accessibilityCriteria).toHaveLength(55);
    expect(new Set(accessibilityCriteria.map(row => row.id)).size).toBe(55);
    expect(accessibilityCriteria.some(row => row.id === '4.1.1')).toBe(false);
    expect(accessibilityCriteria.filter(row => row.level === 'AA')).toHaveLength(24);
    expect(container.textContent).toContain('Admin Center is outside this assessment scope');
    expect(container.textContent).toContain('Assessment is pending');
    expect(container.querySelector('a[href="https://developer.chrome.com/docs/lighthouse/overview"]')).not.toBeNull();
    expect(container.querySelector('table[aria-label="Accessibility concerns"]')?.textContent).toContain('Needs review');
    expect(container.textContent).toContain('Assessment is pending for waepa-gi');
    await chooseSite('all');
    expect(container.textContent).toContain('Assessment is pending for all prototype sites');
  });
  it("does not present missing Siteimprove results as a passing scan", async () => {
    await render('/admin-center/accessibility?site=asce', h(AccessibilityWorkspace), '/admin-center/accessibility');
    expect(container.textContent).toContain('Accessibility tracking setup pending');
    expect(container.textContent).toContain('No scan results are available');
    expect(container.textContent).toContain('Admin Center is outside this assessment scope');
    expect(container.querySelector('a[href="/admin-center/library/accessibility?site=asce"]')).not.toBeNull();
    await chooseSite('waepa');
    expect(container.textContent).toContain('Assessment is pending for waepa');
    expect(container.querySelector('a[href="/admin-center/library/accessibility?site=waepa"]')).not.toBeNull();
  });
  it("opens Site information first and displays the saved branding and TPA details", async () => {
    await render('/admin-center/library?site=asce');
    expect(tab('Overview').getAttribute('aria-selected')).toBe('true');
    expect(tab('Site information').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelectorAll('table')).toHaveLength(1);
    expect(container.querySelector('table[aria-label="Site information"]')?.textContent).toContain('Association contexts');
    expect(tab('TPA information')).toBeUndefined();
    expect(tab('Association information')).toBeUndefined();
    expect(container.querySelector('img[alt="ASCE logo"]')?.getAttribute('src')).toBeTruthy();
    expect(container.textContent).toContain('Pearl Insurance');
    expect(container.textContent).not.toContain('MCR Associations!D16');
  });
  it("opens Site information from the retired requirements report URL", async () => {
    await render("/admin-center/library/overview?site=asce&view=requirements");
    expect(location()).toBe("/admin-center/library/overview?site=asce");
    expect(container.querySelector('table[aria-label="Site information"]')).not.toBeNull();
    expect(container.textContent).not.toContain("Download full requirements");
    expect(container.querySelector("iframe")).toBeNull();
  });
  it.each([
    { tpa: 'WAEPA', standard: 'waepa', sibling: 'waepa-gi', standardProduct: 'Short-Term Disability' },
    { tpa: 'AMAI', standard: 'ama', sibling: 'ama-gi', standardProduct: 'Group 20-Year Level Term Life Insurance' },
  ])("groups $tpa Sites and keeps coverage scoped to the selected Site", async ({ tpa, standard, sibling, standardProduct }) => {
    await render(`/admin-center/library/coverage?site=${standard}`);
    expect(container.querySelectorAll('table')).toHaveLength(1);
    expect(container.querySelector('table[aria-label="Coverages"]')?.textContent).toContain(standardProduct);
    expect(tab('Coverage').getAttribute('aria-selected')).toBe('true');
    const selector = container.querySelector('[aria-label="Site scope selector"]')!;
    expect(selector.querySelector<HTMLInputElement>('input[role="combobox"]')?.labels?.[0].textContent).toBe('Site');
    expect(selector.querySelector<HTMLInputElement>('input[role="combobox"]')?.value).toBe(standard);
    await click(selector.querySelector<HTMLElement>('button[aria-label="Open"]')!);
    const listbox = document.querySelector('[role="listbox"]')!;
    expect(listbox.firstElementChild?.getAttribute('role')).toBe('option');
    expect(listbox.firstElementChild?.textContent).toBe('Global template');
    expect(listbox.textContent?.match(/Global template/g)).toHaveLength(1);
    const siteLabels = [...listbox.querySelectorAll('[role="group"] [role="option"]')].map(option => option.textContent);
    expect(siteLabels).toEqual(siteLabels.map(label => label?.toLowerCase()));
    const group = listbox.querySelector(`[role="group"][aria-label="${tpa}"]`)!;
    const options = [...group.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(options.map(option => option.textContent)).toEqual([standard, sibling]);
    await click(options[1]);
    expect(location()).toBe(`/admin-center/library/coverage?site=${sibling}`);
    const coverage = container.querySelector('table[aria-label="Coverages"]')!;
    expect(coverage.textContent).toContain('Group Term Life');
    expect(coverage.textContent).not.toContain(standardProduct);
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
    await waitForTable('Flow decisions');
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
    const references = await waitForTable('Flow decisions');
    expect(references.textContent).toContain("Preview");
    expect(references.textContent).not.toContain("Saved advisor journey");
  });
  it("uses the selected Site's saved Home route for its interactive preview", async () => {
    const saved = structuredClone(catalog);
    saved.data.pages.find(page => page.key === "home")!.definition.path = "/";
    vi.mocked(readLibraryCatalog).mockResolvedValue(saved);
    await render("/admin-center/library/site-preview?site=asce");
    expect(tab('Overview').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('[aria-label="Overview views"] [aria-selected="true"]')?.textContent).toBe('Site preview');
    const preview = container.querySelector("iframe")!;
    expect(new URL(preview.src).pathname).toBe("/");
    expect(new URL(preview.src).searchParams.get("site")).toBe("asce");
    await click(tab('Site information'));
    expect(container.querySelector('table[aria-label="Site information"]')).not.toBeNull();
    await click(tab('Site preview'));
    expect(container.querySelector('iframe')).not.toBeNull();
  });
  it("shows the effective layout in Theme settings and preserves old bookmarks", async () => {
    await render("/admin-center/library/templates?site=ama-gi&projectState=Future&libraryTemplate=express");
    expect(tab("Templates")).toBeUndefined();
    expect(tab("Configurations")?.getAttribute('aria-selected')).toBe('true');
    let table = await waitForTable('Theme & branding settings');
    expect(table.querySelector('tbody tr')?.cells[1].textContent).toContain('Single-page');
    expect(table.querySelector('tbody tr')?.cells[1].textContent).not.toContain('Default: Multi-page');
    await chooseSite('all');
    expect(new URLSearchParams(location().split('?')[1]).has('libraryTemplate')).toBe(false);
    table = await waitForTable('Theme & branding settings');
    expect(table.querySelector('tbody tr')?.cells[1].textContent).toContain('Default: Multi-page');
  });

  it("shows Validations as a main tab and keeps Site as the Library filter", async () => {
    await render("/admin-center/library/pages?site=asce");
    expect(tab("Validations")).toBeDefined();
    expect(container.querySelector('input[role="combobox"]')?.getAttribute('value')).toBe('asce');
    expect(container.querySelector('[aria-label$=" filters"]')).toBeNull();
    expect([...container.querySelectorAll('label')].some(label => label.textContent === 'Project state' || label.textContent === 'Template')).toBe(false);
    expect([...container.querySelectorAll('[role="option"]')].some(option => option.textContent === "Validation")).toBe(false);
    const membership = [...container.querySelectorAll('table[aria-label="Pages"] tbody tr')].find(row => row.querySelector("a")?.textContent === "Membership")!;
    expect(membership.textContent).not.toContain("Membership ID");
    expect(membership.querySelector('a[href*="q=member-id"]')).not.toBeNull();
    expect(membership.querySelector("a")?.getAttribute("href")).toContain("/membership");
    expect(container.querySelector('table[aria-label="Pages"] thead')?.textContent).not.toContain("Preview");
    await click(tab("Fields"));
    expect(container.querySelector('[aria-label="Fields filters"]')).toBeNull();
    await click(tab("Validations"));
    const validation = container.querySelector('table[aria-label="Validation"]')!;
    expect(validation.textContent).toContain("Validation rule");
    expect(validation.textContent).toContain("Error message");
    expect(container.querySelector('[aria-label="Validation filters"]')).toBeNull();
  });
  it("shows AMA's physician membership fields in Fields and their spouse condition in Validation", async () => {
    await render("/admin-center/library/fields?site=ama&pages=membership");
    const table = container.querySelector('table[aria-label="Fields"]')!;
    expect(table.textContent).toContain("ama-physician-first-name");
    expect(table.textContent).toContain("ama-physician-email");
    expect(table.textContent).toContain("Membership page · Member");
    expect(table.querySelector("thead")?.textContent).not.toContain("When shown");
    expect(table.textContent).not.toContain("member-id");
    await render("/admin-center/library/validation?site=ama&table=validation&q=ama-physician-email");
    // The physician email validates its format only under the spouse condition.
    expect(container.querySelector('table[aria-label="Validation"]')?.textContent).toContain("Valid email address");
    expect(container.querySelector('table[aria-label="Validation"]')?.textContent).toContain("Enter a valid email address.");
    expect(container.querySelector('table[aria-label="Validation"]')?.textContent).toContain("Spouse of Physician");
  });
  it("lists field placements alongside Storybook links and authored options", async () => {
    vi.mocked(readLibraryCatalog).mockResolvedValue({ ...readSharedCatalogFile(), revision: "saved-fields" });
    await render("/admin-center/library/fields?site=all&q=state-province");
    const table = container.querySelector('table[aria-label="Fields"]')!;
    expect([...table.querySelectorAll("thead th")].map(cell => cell.textContent)).toEqual(["Field ID", "Input label", "Appears in", "Input type", "Input component", "Keyboard", "Options", "Default option", "Helper text", ...projectColumns]);
    const state = table.querySelector("tbody tr")!;
    expect(state.cells[0].textContent).toBe("state-province");
    expect(state.cells[2].textContent).toContain("Home eligibility card");
    expect(state.querySelector('a[href*="forms-fieldrenderer--searchable-select"]')).not.toBeNull();
    expect(state.querySelectorAll("li")).toHaveLength(67);
    expect(state.textContent).toContain('Alabama (value="AL")');
    await render("/admin-center/library/fields?site=asce&q=needs-annual-income");
    expect(container.querySelector('table[aria-label="Fields"] tbody td:nth-child(3)')?.textContent).toContain("Needs calculator drawer");
  });
  it("shows one row per shared field, with searchable and sortable component names", async () => {
    await render("/admin-center/library/fields?site=asce&table=field-usage&view=definitions&component=Home+eligibility+card&q=gender");
    const table = () => container.querySelector('table[aria-label="Fields"]')!;
    const rows = () => [...table().querySelectorAll<HTMLTableRowElement>("tbody tr")];
    const gender = rows().filter(row => row.cells[0]?.textContent === "gender");
    expect(gender).toHaveLength(1);
    expect(gender[0].cells[2].textContent).toContain("Eligibility page · Member");
    expect(gender[0].cells[2].textContent).not.toContain("Coverage page");
    expect(gender[0].cells[2].textContent).not.toContain("Quote calculator drawer");
    expect(gender[0].cells[2].textContent).toContain("Home eligibility card");
    expect(container.querySelectorAll("table")).toHaveLength(1);
    expect(container.querySelector('[aria-label="Fields filters"] [role="combobox"]')).toBeNull();
    expect(tab("By component")).toBeUndefined();
    expect(tab("Field definitions")).toBeUndefined();

    await render("/admin-center/library/fields?site=asce&q=Quote+calculator+drawer");
    const placements = () => rows().map(row => row.cells[2].textContent ?? "");
    expect(placements().length).toBeGreaterThan(1);
    expect(placements().every(value => value.includes("Quote calculator drawer"))).toBe(true);
    await click(table().querySelector<HTMLElement>('thead th:nth-child(3) [role="button"]')!);
    expect(table().querySelector("th[aria-sort=ascending]")?.textContent).toBe("Appears in");
  });
  it("lists conditional member and spouse Coverage questions under the configured headings", async () => {
    await render("/admin-center/library/fields?site=all&pages=coverage");
    const table = container.querySelector('table[aria-label="Fields"]')!;
    const placements = [...table.querySelectorAll("tbody td:nth-child(3)")].map(cell => cell.textContent).join("\n");
    for (const component of [
      "Coverage page · Member · Personal Details", "Coverage page · Spouse · Personal Details",
      "Coverage page · Member · Work & Income", "Coverage page · Spouse · Work & Income",
    ]) expect(placements).toContain(component);
    expect(table.textContent).toContain("tobacco-last-used");
    expect(table.textContent).toContain("spouse-tobacco-products");
    expect(table.textContent).not.toContain("Self Coverage Tobacco");
    expect(table.textContent).not.toContain("gender");
  }, 120000);
  it("opens Emails directly to previews for All and a selected Site", async () => {
    await render("/admin-center/library/communications?site=all");
    expect(tab("Emails")).toBeDefined();
    expect(tab("Email previews")).toBeUndefined();
    expect((await waitForTable('Email templates')).textContent).toContain("Application saved");
    await chooseSite("waepa");
    expect(tab("Emails")).toBeDefined();
    expect(tab("Email previews")).toBeUndefined();
    expect(container.textContent).toContain("Application saved");
    expect(tab("Stored records")).toBeUndefined();
    expect(tab("Templates")).toBeUndefined();
    expect(tab("Configuration Options")).toBeUndefined();
  });
  it.each(["site=waepa-gi", "client=waepa", ""])("redirects legacy email bookmarks to Communications (%s)", async query => {
    const expectedSite = query === "site=waepa-gi" ? "waepa-gi" : query ? "waepa" : "all";
    await render(`/mock-email-preview?${query}`, h(MockEmailPreview), "*");
    expect(location()).toBe(`/admin-center/library/communications?site=${expectedSite}`);
  });
  it("keeps the requested main tab order for All and a selected Site", async () => {
    vi.mocked(readLibraryCatalog).mockResolvedValue({ ...readSharedCatalogFile(), revision: "forms-navigation" });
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
    expect([...table.querySelectorAll('thead th')].map(cell => cell.textContent)).toEqual(["Change", "Description", "Reason", ...projectColumns]);
    expect([...table.querySelectorAll('tbody tr')].map(row => row.querySelector('td')?.textContent)).toEqual(requirementChanges.map(change => change.id));
    expect(table.textContent).toContain("Sites that skip the landing page typically provide their own rate tool.");
  });
  it("opens unfiltered Coverage from global Calculations until a Site is selected", async () => {
    await render("/admin-center/library/rules?site=all&view=calculations");
    const link = container.querySelector<HTMLElement>('a[href*="/library/coverage?site=all"]')!;
    expect(link.getAttribute('href')).toBe('/admin-center/library/coverage?site=all');
    await click(link);
    expect((await waitForTable('Coverages')).querySelector('tbody tr')).not.toBeNull();
  });
  it("lists formula records with their mock or requirement authority", async () => {
    await render("/admin-center/library/formulas?site=asce");
    expect(tab('Calculations').getAttribute('aria-selected')).toBe('true');
    expect(location()).toBe('/admin-center/library/rules?site=asce&view=calculations');
    const table = container.querySelector('table[aria-label="Formulas"]')!;
    expect([...table.querySelectorAll('thead th')].map(cell => cell.textContent)).toEqual(["Formula", "Status", "Authority", "Statement", "Values", ...projectColumns]);
    expect([...table.querySelectorAll('tbody tr')].map(row => row.querySelector('td span')?.textContent)).toEqual(formulas.map(formula => formula.id));
    expect(table.textContent).toContain("LI: $0.12 per $1,000");
    expect(table.textContent).toContain("Life and Disability coverage needs");
    expect(table.textContent).toContain("Round estimates to the nearest $100.");
    expect(table.textContent).toContain("Mock");
    await click(container.querySelector<HTMLElement>('a[href*="annual+credit"]')!);
    expect((await waitForTable('Coverages')).textContent).toContain("Annual credit");
  });
  it("keeps collection fields in Fields and page previews on page names", async () => {
    await render("/admin-center/library/pages?site=waepa&table=pages&q=eligibility");
    const table = container.querySelector('table[aria-label="Pages"]')!;
    expect(table.textContent).not.toContain("Your Child(ren)");
    expect(table.querySelector("details summary")?.textContent).toBe('Layout previews');
    expect(table.querySelector('a[href*="/eligibility?"]')?.textContent).toBe("Eligibility");
    await render("/admin-center/library/fields?site=waepa&pages=eligibility&table=fields&q=child-first-name");
    expect(container.querySelector('table[aria-label="Fields"] tbody td:nth-child(3) a')?.textContent).toBe("Add/edit child modal");
    expect(container.querySelectorAll('table[aria-label="Fields"] tbody tr:has(td)')).toHaveLength(1);
  });
  it("shows WAEPA's effective child collection fields", async () => {
    await render("/admin-center/library/fields?site=waepa&pages=eligibility&table=fields&q=child-first-name");
    expect(container.querySelector('table[aria-label="Fields"] tbody td:nth-child(3) a')?.textContent).toBe("Add/edit child modal");
    expect(container.querySelector('table[aria-label="Fields"] tbody tr td')?.textContent).toContain("child-first-name");
  });
  it("shows Analytics components, types, locations and searchable vendor tags", async () => {
    const savedTag: AnalyticsTag = {
      id: analyticsTagId("eligibility", "page", "page"), elementKey: "page", pageId: "eligibility", label: "Eligibility", kind: "page",
      events: ["view"], sites: ["waepa"], status: "local-hook", trigger: "view", permittedProperties: ["siteKey"],
      description: "Stored description", source: "prototype-definition", sourceFile: "test", condition: "Visible",
      adobe: { mapping: "eligibility-page", status: "not-configured" }, contentsquare: { mapping: "eligibility-view", status: "not-configured" },
    };
    vi.mocked(readLibraryCatalog).mockResolvedValue({ ...catalog, analyticsTags: [savedTag] });
    await render("/admin-center/library/analytics?site=waepa&q=eligibility-view");
    const table = container.querySelector('table[aria-label="Analytics"]')!;
    expect([...table.querySelectorAll("th")].map(header => header.textContent)).toEqual(["Component", "Component type", "Where it appears", "Tracking", ...projectColumns]);
    expect(table.querySelectorAll("tbody tr")).toHaveLength(1);
    expect([...table.querySelectorAll("tbody td")].map(cell => cell.textContent)).toEqual([
      "Eligibility", "Page", "/eligibility", "Adobe Analytics · eligibility-page\nContentsquare · eligibility-view",
      "Current", "Multi-pageSingle-pageExpress",
    ]);
    expect(container.querySelector('[aria-label="Analytics filters"]')).toBeNull();
    expect(container.textContent).not.toMatch(/local hooks|proposed|coverage review checklist/i);
  });
  it("shows Analytics event status, vendor values, and the actual Site layout links", async () => {
    vi.mocked(readLibraryCatalog).mockResolvedValue(readSharedCatalogFile());
    await render('/admin-center/library/analytics?site=asce&view=events&q=portal.v1%2Fhome%2Fbutton%2Fquote-get-estimates&projectState=Future&libraryTemplate=single');
    const events = await waitForTable('Analytics events');
    expect(events.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(events.textContent).toContain('Multi-page · Planned');
    expect(events.textContent).toContain('Single-page · Unavailable');
    expect(events.textContent).toContain('Express · Planned');
    expect(events.textContent).toContain('Unmapped');
    expect(events.querySelector('a[href*="flow=quote"][href*="libraryTemplate=express"]')).not.toBeNull();
    const filters = [...container.querySelectorAll('[role="combobox"]')].filter(input => !input.closest('.MuiTablePagination-root'));
    expect(filters).toEqual([container.querySelector('[aria-label="Site scope selector"] [role="combobox"]')]);
    await click(tab('Review plan'));
    expect(container.textContent).toContain('Planned measurement and delivery checks');
    expect(container.querySelector('a[href*="stage=after-submission"]')?.textContent).toBe('Express after submission');
  });
  it("groups repeated Analytics locations under one area and keeps collapsed pages searchable", async () => {
    vi.mocked(readLibraryCatalog).mockResolvedValue(readSharedCatalogFile());
    await render(`/admin-center/library/analytics?site=asce&q=${encodeURIComponent("Eligibility page · form actions")}`);
    const table = container.querySelector('table[aria-label="Analytics"]')!;
    const rows = table.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(1);
    expect(rows[0].querySelector("td")?.textContent).toBe("Next / submit");
    const locations = rows[0].querySelector("td:nth-child(3)")!;
    const disclosure = locations.querySelector<HTMLButtonElement>("button")!;
    expect(locations.firstElementChild?.firstElementChild?.textContent).toBe("Form actions");
    expect(disclosure.textContent).toMatch(/^View \d+ pages$/);
    expect(disclosure.getAttribute("aria-expanded")).toBe("false");
    const details = document.getElementById(disclosure.getAttribute("aria-controls")!)!;
    expect(details.hidden).toBe(true);
    await click(disclosure);
    expect(details.hidden).toBe(false);
    const pages = [...details.querySelectorAll("li")].map(page => page.textContent!);
    expect(pages).toEqual(expect.arrayContaining(["Eligibility", "Membership"]));
    expect(pages).toEqual([...pages].sort((a, b) => a.localeCompare(b)));
    await click(disclosure);
    expect(details.hidden).toBe(true);
  });
  it("moves the theme preview to Site Builder and keeps branding settings in Configurations", async () => {
    await render("/admin-center/library/themes");
    expect(container.querySelector('[aria-label="Primary color picker"]')).toBeNull();
    expect(container.querySelector('table[aria-label="Theme & branding settings"]')).not.toBeNull();
    expect(container.querySelector('a[href="/admin-center/site-builder?view=theme&site=all"]')).not.toBeNull();
    expect(container.textContent).toContain("Application theme preview");
    expect(container.textContent).toContain("Branding guidelines");
  });
  it('browses Content by section and keeps the section when changing Site', async () => {
    vi.mocked(readLibraryCatalog).mockResolvedValue({ ...readSharedCatalogFile(), revision: 'unified-content' });
    await render('/admin-center/library/content?site=asce');
    expect(tab('Content').getAttribute('aria-selected')).toBe('true');
    expect(tab('CMS')).toBeUndefined();
    expect(container.querySelector('[aria-label="Content views"]')).toBeNull();
    expect(container.querySelector('label')?.textContent).not.toBe('View');
    expect(container.querySelector('section[aria-label="Shared wording"]')).not.toBeNull();
    expect(container.querySelector('section[aria-label="Documents"]')).not.toBeNull();
    const membership = [...container.querySelectorAll<HTMLElement>('section[aria-label="Pages"] button')].find(button => button.textContent === 'Membership')!;
    await click(membership);
    const effective = await waitForTable('Membership');
    expect(effective.textContent).toContain('Civil Engineering');
    expect(effective.textContent).toContain('requirements/sites/asce/pages/membership.json');
    await chooseSite('all');
    const global = await waitForTable('Membership');
    expect(global.querySelector('thead')?.textContent).toContain('Global value');
    expect(global.textContent).not.toContain('Civil Engineering');
    await click(tab('Emails'));
    await waitForTable('Email templates');
    expect(location()).toContain('/admin-center/library/emails');
    expect(tab('Emails').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('table[aria-label="Email templates"]')).not.toBeNull();
    expect(container.querySelector('[placeholder="Search email templates…"]')).toBeNull();
    expect(container.querySelector('#email-type-filter-label')).toBeNull();
  });
  it('opens a Content reference and shows the Express receipt wording in its owning page', async () => {
    await render('/admin-center/library/content?site=asce&usedInPage=receipt&q=receipt.express.&table=content');
    const table = await waitForTable('Content');
    expect(table.textContent).toContain('Track your submitted application in Applicant Admin.');
    expect(table.textContent).toContain('Future');
    expect(table.textContent).toContain('Express');
    expect(table.querySelector('a[href*="libraryTemplate=express"][href*="q=receipt"]')?.textContent).toBe('Receipt');
    expect([...container.querySelectorAll('a[href="/admin-center/library/content?site=asce"]')].some(link => link.textContent === 'Browse all content')).toBe(true);
    await render('/admin-center/library/content?site=asce&usedInPage=payment&table=content&projectState=All&libraryTemplate=express');
    expect((await waitForTable('Content')).querySelector('a[href*="table=express-records"][href*="express-payment-collection"]')?.textContent).toBe('Payment after approval');
  });
  it('opens Express as a flow and keeps its scope when browsing another domain until cleared', async () => {
    await render('/admin-center/library/flows?site=asce&view=steps');
    await waitForTable('Flow decisions');
    await click(tab('Express'));
    expect(location()).toContain('flow=express&projectState=All&libraryTemplate=express');
    expect((await waitForTable('Flow decisions')).textContent).toContain('Express case review after submission');
    expect(container.querySelector('table[aria-label="Express records"]')).toBeNull();
    expect(tab('Rules').getAttribute('href')).toBe('/admin-center/library/rules?site=asce');
    await click(tab('Content'));
    expect(location()).toBe('/admin-center/library/content?site=asce&projectState=All&libraryTemplate=express');
    const chip = container.querySelector<HTMLElement>('[aria-label^="Template and state: Express · Current and Future"]')!;
    expect(chip).not.toBeNull();
    await act(async () => chip.dispatchEvent(new KeyboardEvent('keyup', { key: 'Delete', bubbles: true })));
    expect(location()).toBe('/admin-center/library/content?site=asce');
    expect(container.querySelector('[aria-label^="Template and state:"]')).toBeNull();
  });
  it('explains tables hidden by a Future scope and offers to include Current requirements', async () => {
    await render('/admin-center/library/accessibility?site=asce&projectState=Future&libraryTemplate=express');
    await vi.waitFor(() => expect(container.querySelector('[role="status"].MuiAlert-root')).not.toBeNull(), { timeout: 10000 });
    const notice = container.querySelector<HTMLElement>('[role="status"].MuiAlert-root')!;
    expect(notice.textContent).toContain('No Future Express records in Accessibility concerns, so that table is hidden.');
    expect(container.querySelector('table[aria-label="Accessibility concerns"]')).toBeNull();
    await click([...notice.querySelectorAll<HTMLAnchorElement>('a')].find(link => link.textContent === 'Include Current requirements')!);
    expect(location()).toBe('/admin-center/library/accessibility?site=asce&libraryTemplate=express');
    expect(await waitForTable('Accessibility concerns')).not.toBeNull();
    expect(container.querySelector('[role="status"].MuiAlert-root')).toBeNull();
  });
  it('keeps the scope from scoped Express configuration records and clears legacy template scope from the chip', async () => {
    await render('/admin-center/library/configurations?site=asce&table=express-records&projectState=Future&libraryTemplate=express');
    expect(tab('Pages').getAttribute('href')).toBe('/admin-center/library/pages?site=asce&projectState=Future&libraryTemplate=express');
    await render('/admin-center/library/pages?site=asce&templates=Express');
    await click(container.querySelector<HTMLElement>('[aria-label^="Template and state: Express · Current and Future"]')!);
    expect(location()).toBe('/admin-center/library/pages?site=asce');
    expect(container.querySelector('[aria-label^="Template and state:"]')).toBeNull();
  });
  it('shows where the Library view is and which record a link narrowed it to', async () => {
    await render('/admin-center/library/fields?site=asce&table=fields&q=member-id');
    const crumbs = container.querySelector('nav[aria-label="Library location"]')!;
    expect([...crumbs.querySelectorAll('a')].map(link => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Admin Center', '/admin-center'],
      ['Portal Library', '/admin-center/library/overview?site=asce'],
      ['Fields', '/admin-center/library/fields?site=asce'],
    ]);
    expect(crumbs.querySelector('[aria-current="page"]')?.textContent).toBe('“member-id”');
    await render('/admin-center/library/pages?site=all');
    expect(container.querySelector('nav[aria-label="Library location"] [aria-current="page"]')?.textContent).toBe('Pages');
  });
  it('keeps effective flow paths and their links on the selected Site', async () => {
    await render('/admin-center/library/flows?site=asce-gi&view=steps');
    const single = await waitForTable('Flow decisions');
    expect(single.textContent).toContain('Home opens the existing embedded application');
    expect(single.querySelector('a[href*="layout-single-page-application--embedded"]')).not.toBeNull();
    expect([...single.querySelectorAll('button')].some(button => button.textContent === 'Payment')).toBe(false);
    expect(container.querySelectorAll('input[role="combobox"]')).toHaveLength(1);
    expect(container.querySelector('[aria-label$=" filters"]')).toBeNull();
    await chooseSite('asce');
    const multi = await waitForTable('Flow decisions');
    expect(multi.textContent).toContain('Start resets the draft');
    expect([...multi.querySelectorAll('button')].some(button => button.textContent === 'Payment')).toBe(true);

    await click(tab('Express'));
    const express = await waitForTable('Flow decisions');
    expect(express.querySelector('a[href*="pages-receipt-whole-page--express-next-steps"]')).not.toBeNull();
    expect(express.querySelector('a[href*="q=express-payment-collection"][href*="site=asce"]')).not.toBeNull();
    const review = [...express.querySelectorAll('button')].find(button => button.textContent === 'Express case review after submission')!;
    await click(review);
    const rule = document.querySelector<HTMLAnchorElement>('a[href*="q=express-underwriting-review"]')!;
    expect(new URL(rule.href).searchParams.get('site')).toBe('asce');
    await click(rule);
    expect((await waitForTable('Express records')).textContent).toContain('the TPA reviews the case');
  });
  it('keeps inherited Resume flow steps visible from legacy Express links', async () => {
    await render('/admin-center/library/flows?site=asce&flow=resume&view=steps&projectState=Future&libraryTemplate=express');
    const table = await waitForTable('Flow decisions');
    expect(table.textContent).toContain('No link issued');
    expect(table.textContent).toContain('Invalid, expired or used link');
    expect(table.querySelector('a[href*="q=resume-magic-link"][href*="recipient=Advisor"]')).not.toBeNull();
    expect(table.querySelector('a[href*="q=resume-magic-link"][href*="recipient=Applicant"]')).not.toBeNull();
    expect(container.querySelector('#flow-panel-resume a[href*="view=resume"]')?.getAttribute('href')).toBe('/admin-center/library/rules?site=asce&view=resume');
  });
  it('lists the shared redirect component content cases from fresh start', async () => {
    await render('/admin-center/library/validation?site=asce&view=states');
    const table = container.querySelector('table[aria-label="Redirect-page content cases"]')!;
    expect(table).not.toBeNull();
    for (const key of ['400', '404', '500', 'technical-error', 'session-expired', 'maintenance']) expect(table.textContent).toContain(key);
    for (const key of ['save-failed', 'save-conflict', 'application-unavailable', 'outcome-unknown', 'link-expired']) expect(table.textContent).not.toContain(key);
    expect(container.textContent).toContain('One global redirect-page component');
  });
  it('keeps configuration values under Configurations and links to the Coverage table', async () => {
    await render('/admin-center/library/configurations?site=asce&view=coverage&q=Coverage%20amount%20dropdown%20order');
    const setting = container.querySelector('table[aria-label="Configurations"] tbody')!;
    expect(setting.querySelectorAll('tr')).toHaveLength(1);
    expect(setting.textContent).toContain('Coverage amount dropdown order');
    expect(setting.querySelector('tr')?.cells[1].textContent).toBe('minimum-to-maximumInherited global default');
    await click(container.querySelector<HTMLElement>('a[href="/admin-center/library/coverage?site=asce"]')!);
    expect(container.querySelector('table[aria-label="Coverages"]')).not.toBeNull();
    await click(tab('Rules'));
    await click([...container.querySelectorAll<HTMLElement>('button[aria-controls^="ruleSection-"]')].find(button => button.textContent === 'Navigation and layout')!);
    expect((await waitForTable('Business rules')).textContent).not.toContain('Stored policy');
    expect(tab('Coverage policies')).toBeUndefined();
    expect(container.querySelector('[aria-label="Configuration types"]')).toBeNull();
  });
  it('opens configuration topics without carrying a linked record into a different view', async () => {
    await render('/admin-center/library/configurations?site=asce&view=portal&q=pages.requirements.payment&table=configurationDefinitions');
    await waitForTable('Configurations');
    await click([...container.querySelectorAll<HTMLElement>('[aria-label="Configuration types"] [role="tab"]')].find(item => item.textContent === 'Coverage')!);
    expect(location()).toBe('/admin-center/library/configurations?site=asce&view=coverage');
    await click([...container.querySelectorAll<HTMLElement>('button[aria-controls^="configurationSection-"]')].find(item => item.textContent === 'Eligibility by product')!);
    expect((await waitForTable('Configurations')).textContent).toContain('Minimum weekly work hours');
    expect(container.querySelector('[aria-label="Configurations filters"]')).toBeNull();
  });
  it('shows each authored Payment page validation once in Express', async () => {
    await render('/admin-center/library/validation?site=asce&view=pages&pages=payment&projectState=All&libraryTemplate=express');
    const table = container.querySelector('table[aria-label="Validation"]')!;
    expect(table.querySelectorAll('tbody tr')).toHaveLength(6);
    expect(table.textContent?.match(/Choose a payment method available for all products\./g)).toHaveLength(1);
    expect(table.textContent).toContain('Next');
    expect(table.textContent).not.toContain('Authorize payment for your current selections');
    await render('/admin-center/library/validation?site=asce&view=fields&pages=payment&projectState=All&libraryTemplate=express&q=bank-routing-number');
    const fields = container.querySelector('table[aria-label="Validation"] tbody')!;
    expect(fields.textContent).toContain('Routing Number');
    expect(fields.textContent).toContain('When an active product uses Bank account');
    expect([...fields.querySelectorAll('tr')].map(row => row.textContent)).toEqual([...new Set([...fields.querySelectorAll('tr')].map(row => row.textContent))]);
    expect(fields.querySelector('a[href*="express-payment-collection"]')?.textContent).toBe('Payment after approval');
  });
  it('opens scoped Coverage eligibility values from a single definition', async () => {
    await render('/admin-center/library/configurations?site=asce&view=coverage&q=coverage-minimum-work-hours');
    const setting = container.querySelector('table[aria-label="Configurations"] tbody')!;
    expect(setting.children).toHaveLength(1);
    await click([...setting.querySelectorAll<HTMLElement>('button')].find(button => button.textContent?.includes('product assignments'))!);
    const assignments = setting.querySelector('table[aria-label="Minimum weekly work hours assignments"]')!;
    expect(assignments.querySelector('th')?.textContent).toBe('Product');
    expect(assignments.textContent).toContain('Member');
    expect(assignments.textContent).toContain('30');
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
    await render('/admin-center/library/coverage?site=asce&section=amounts&product=li-term');
    expect(tab('Amounts').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('table[aria-label="Coverage amounts"] tbody')?.textContent).toContain('with verified existing coverage for this product');
  });
  it('finds downstream G-numbers and shows the different roles inline', async () => {
    await render('/admin-center/library/coverage?site=avma&category=LI&q=G-14884-0');
    const life = container.querySelector('table[aria-label="Coverages"] tbody')!;
    expect([...life.querySelectorAll('tr')].map(row => row.cells[0].textContent)).toEqual(['Family Group Life Insurance']);
    await render('/admin-center/library/coverage?site=avma&category=DI&q=G-14884-8');
    const summary = container.querySelector('table[aria-label="Coverages"] tbody')!;
    const protection = [...summary.querySelectorAll('tr')].find(row => row.textContent?.includes('Basic Protection Package'))!;
    expect(protection.textContent).toMatch(/G-14884-8[^\n]*portal placeholder/i);
    expect(protection.textContent).toMatch(/G-14884-0[^\n]*premium rating.*policy issuance/i);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  it('shows separate business columns with direct brochure, amount, and rider links', async () => {
    await render('/admin-center/library/coverage?site=asce&q=G-10500-1');
    const table = container.querySelector('table[aria-label="Coverages"]')!;
    const row = table.querySelector('tbody tr')!;
    const headers = [...table.querySelectorAll('th')].map(th => th.textContent);
    expect(container.querySelector('[aria-label="Coverages table actions"]')).toBeNull();
    expect(container.textContent).not.toMatch(/Export CSV|Export XML/);
    expect(headers).toEqual(expect.arrayContaining(['Coverage', 'G-number', 'Plan code', 'Amount control', 'Product residency exclusions', 'Payment frequencies', 'Rate information']));
    expect([...row.querySelectorAll('td')].map(td => td.textContent)).toEqual(expect.arrayContaining(['G-10500-1', '101']));
    expect(row.textContent).toContain('$2,000,000');
    expect(row.textContent).toContain('Member:\nDropdown\nDefault: $10,000');
    expect(row.textContent).toContain('Monthly\nQuarterly\nSemiannually\nAnnually\nDefault: Monthly');
    expect(row.textContent).toContain('Chronic Illness Rider (CIR) · Optional');
    expect(row.querySelector('a[aria-label^="View brochure"]')?.getAttribute('href')).toMatch(/\.pdf$/);
    const amountLink = row.querySelector<HTMLAnchorElement>('a[href*="view=amounts"]')!;
    expect(amountLink.textContent).toBe('Amount details');
    await click(amountLink);
    expect(location()).toBe('/admin-center/library/coverage?site=asce&view=amounts&product=li-term');
    expect((await waitForTable('Coverage amounts')).textContent).toContain('$10,000–$1,000,000');
    await click(container.querySelector<HTMLElement>('table[aria-label="Coverage amounts"] tbody a')!);
    const rider = container.querySelector<HTMLAnchorElement>('table[aria-label="Coverages"] tbody a[href*="view=riders"]')!;
    expect(rider.textContent).toBe('Chronic Illness Rider (CIR)');
    await click(rider);
    expect((await waitForTable('Riders')).textContent).toContain('Chronic Illness Rider (CIR)');
    expect(container.querySelector('table[aria-label="Riders"] tbody a')?.textContent).toBe('Group Term Life Insurance');
    expect(row.querySelector('[aria-expanded]')).toBeNull();
  });
  it('shows benefit periods and rider conditions without disclosures', async () => {
    await render('/admin-center/library/coverage?site=asce&q=90 days');
    const row = container.querySelector('table[aria-label="Coverages"] tbody tr')!;
    expect(row.textContent).toContain('Group Disability Income Insurance');
    expect(row.textContent).toContain('90 days');
    await click(tab('Riders'));
    const table = container.querySelector('table[aria-label="Riders"]')!;
    expect(table.textContent).toContain('Chronic Illness Rider (CIR)');
    expect(table.textContent).toContain('Rider residency exclusions');
    expect(table.querySelector('tbody button')).toBeNull();
    expect(container.textContent).toContain('Base coverage');
  });
  it('groups AMA rider placements under a single definition across the three layouts', async () => {
    for (const template of ['multi', 'single', 'express']) {
      await render(`/admin-center/library/coverage?site=ama&view=riders&rider=rider.ama.r38&projectState=Future&libraryTemplate=${template}`);
      const table = await waitForTable('Riders');
      expect(table.querySelectorAll('tbody tr')).toHaveLength(1);
      expect(table.querySelector('tbody td')?.textContent).toBe('Waiver of Premium Rider');
      expect(table.querySelectorAll('tbody a')).toHaveLength(5);
      for (const layout of ['Multi-page', 'Single-page', 'Express']) expect(table.textContent).toContain(layout);
      expect(container.querySelector('[aria-label="Riders filters"]')).toBeNull();
      expect(container.querySelectorAll('[aria-label="Site scope selector"]')).toHaveLength(1);
    }
    await chooseSite('ama-gi');
    expect(container.textContent).toContain('This record has no matching assignment for the selected Site.');
    await click([...container.querySelectorAll<HTMLElement>('a')].find(link => link.textContent === 'Browse all riders')!);
    expect(location()).toBe('/admin-center/library/coverage?site=ama-gi&view=riders');
    expect(container.textContent).toContain('This Site has no standalone Home Quote entry.');
  });
  it('opens the selected Coverage stage in each layout and keeps Home Quote scoped to routed Home', async () => {
    await import('./library/flows/StoredFlowsLibrary');
    const follow = async (name: string) => {
      const link = [...container.querySelectorAll<HTMLAnchorElement>('a')].find(link => link.textContent === name)!;
      await render(link.getAttribute('href')!);
    };
    for (const [label, template] of [['Multi-page', 'multi'], ['Single-page', 'single'], ['Express', 'express']]) {
      await render('/admin-center/library/coverage?site=asce&view=amounts');
      await follow(`${label} Coverage`);
      expect(location()).toContain(`stage=coverage-options&projectState=All&libraryTemplate=${template}`);
      expect(container.querySelector('[aria-label="Effective application paths"]')?.textContent).toContain(`Displayed path: ${label}`);
      expect(container.querySelector('[aria-label="Flow location"]')?.textContent).toContain('Choose your coverage');
    }
    await render('/admin-center/library/coverage?site=asce');
    await follow('Home Quote flow');
    expect(location()).toContain('flow=quote&projectState=All&libraryTemplate=multi');
    expect(container.querySelector('[aria-label="Flow presentation"]')).not.toBeNull();
  });
  it("reports read errors and never displays a catalog fallback", async () => {
    vi.mocked(readLibraryCatalog).mockRejectedValue(new Error("Database unavailable"));
    await render("/admin-center/library/pages");
    expect(container.textContent).toContain("Database unavailable");
    expect(container.querySelector("table")).toBeNull();
  });
  it("uses the stored TPA for Sites across different hosting Associations", async () => {
    const changed = structuredClone(catalog);
    changed.data.associationEntities.find(client => client.key === "asce")!.acronym = "SAVED ASSOCIATION";
    changed.data.organizationProfiles.find(profile => profile.organizationKey === "tpa-asce")!.definition.acronym = "SAVED TPA";
    vi.mocked(readLibraryIdentities).mockResolvedValue(changed.data);
    await render("/admin-center/library/client-information?site=asce");
    const selector = container.querySelector<HTMLInputElement>('[aria-label="Site scope selector"] input');
    expect(selector?.value).toBe("asce");
    await click(container.querySelector<HTMLElement>('[aria-label="Site scope selector"] button[aria-label="Open"]')!);
    const group = document.querySelector('[role="listbox"] [role="group"][aria-label="SAVED TPA"]')!;
    expect([...group.querySelectorAll('[role="option"]')].map(option => option.textContent)).toEqual([
      "asce", "asce-gi", "avmalifetrust", "avmalifetrustgrad",
    ]);
    expect(readLibraryIdentities).toHaveBeenCalledTimes(1);
    expect(readLibraryCatalog).toHaveBeenCalledExactlyOnceWith('asce');
  });
  it("shows a single template setting without placeholder templates", async () => {
    await render("/admin-center/library/configurations?site=all&view=theme&q=Application template");
    const table = container.querySelector('table[aria-label="Theme & branding settings"]')!;
    expect(table.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(table.textContent).toContain("Single-page");
    expect(table.textContent).toContain("Multi-page");
    expect(table.textContent).not.toContain("Fast Track");
  });

  it("links each page composition once and opens the canonical component from Pages", async () => {
    vi.mocked(readLibraryCatalog).mockResolvedValue({ ...readSharedCatalogFile(), revision: "saved-components" });
    await render("/admin-center/library/pages?site=asce&table=pages&q=resume-code");
    const table = container.querySelector('table[aria-label="Pages"]')!;
    expect(tab("Components")).toBeDefined();
    const stories = [...table.querySelectorAll<HTMLAnchorElement>('a[href*="path=/story/"]')];
    expect(stories).toHaveLength(1);
    expect(stories[0].href).toContain('pages-resume-whole-page--phone-code');
    const component = table.querySelector<HTMLAnchorElement>('a[href*="/library/components"][href*="q=component-field-renderer"]')!;
    expect(component.href).toContain('pages=resume-code');
    await click(component);
    expect((await waitForTable('Components')).querySelectorAll('tbody tr')).toHaveLength(1);
    expect(location()).toContain('site=asce');
    expect(container.querySelector('[aria-label="Components filters"]')).toBeNull();
    expect(table.textContent).not.toContain("Review page components");
  });
  it("shows rule sequence, category tags, dependencies, and behavior as columns", async () => {
    await render("/admin-center/library/rules?site=all&q=form-navigation-destination");
    const table = container.querySelector('table[aria-label="Business rules"]')!;
    const headings = [...table.querySelectorAll('thead th')].map(cell => cell.textContent);
    expect(headings).toContain("Sequence");
    expect(headings).toContain("Category");
    expect(headings).toContain("Depends on");
    expect(table.textContent).toContain("Resolve the participating form destination");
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

it('links the Single-page frame and keeps the routed component placements distinct', async () => {
  await render('/admin-center/library/pages?site=ama-gi&q=home');
  const page = await waitForTable('Pages');
  expect(page.querySelector('a[href*="layout-single-page-application--embedded"]')).not.toBeNull();
  expect(page.querySelector('a[href*="q=component-quote-calculator"]')).toBeNull();
  await click(page.querySelector<HTMLAnchorElement>('a[href*="q=component-single-page-sections"]')!);
  const embedded = await waitForTable('Components');
  expect(embedded.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(embedded.textContent).toContain('Edit completed section');
  expect(embedded.textContent).toContain('Single-page');
  expect(embedded.querySelector('[title="Multi-page"]')).toBeNull();
  await render('/admin-center/library/components?site=asce&pages=home&q=component-quote-calculator&libraryTemplate=multi');
  expect((await waitForTable('Components')).textContent).toContain('Multi-page / Express');
});

it('keeps the shared component and its Express example inspectable when the Site disables Payment', async () => {
  await render('/admin-center/library/forms?site=asce&q=payment&libraryTemplate=express');
  const forms = await waitForTable('Forms');
  const link = forms.querySelector<HTMLAnchorElement>('a[href*="/components?"][href*="pages=payment"]')!;
  await click(link);
  const components = await waitForTable('Components');
  expect(components.textContent).toContain('Optional · Multi-page / Single-page / Express after approval');
  expect(components.querySelector('a[href*="pages-payment-whole-page--after-approval"]')).not.toBeNull();
  await render('/admin-center/library/components?site=asce-gi&pages=payment&q=component-payment-sections&projectState=Future&libraryTemplate=express');
  const disabled = await waitForTable('Components');
  expect(disabled.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(disabled.textContent).toContain('Page is not used on this Site');
  expect(disabled.querySelector('a[href*="q=express-payment-collection"][href*="site=asce-gi"]')).not.toBeNull();
  expect(disabled.querySelector('a[href*="/forms?"][href*="q=payment&"]')?.textContent).toBe('Payment form');
  expect(disabled.textContent).not.toContain('Credit card details form');
});

it('opens the specific field-renderer example and retains its context when changing Site', async () => {
  await render('/admin-center/library/fields?site=asce&pages=membership&q=email');
  const fields = await waitForTable('Fields');
  await click(fields.querySelector<HTMLAnchorElement>('a[href*="q=component-field-renderer"][href*="example=forms-fieldrenderer--email"]')!);
  const components = await waitForTable('Components');
  expect(components.textContent).toContain('Preview Email');
  expect(components.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(container.querySelector('a[href*="/fields?"][href*="q=email"][href*="pages=membership"]')).not.toBeNull();
  await chooseSite('ama-gi');
  expect(location()).toContain('example=forms-fieldrenderer--email');
  expect((await waitForTable('Components')).textContent).toContain('Preview Email');
  expect(container.querySelector('[aria-label$=" filters"]')).toBeNull();
});

it.each(['all', 'asce'])('shows the global Forms inventory under %s with only the requested columns', async site => {
  await render(`/admin-center/library/forms?site=${site}&hosting=External`);
  const table = container.querySelector('table[aria-label="Forms"]')!;
  expect(tab('Forms')).toBeDefined();
  expect(table).not.toBeNull();
  expect([...table.querySelectorAll('tbody tr')]).toHaveLength(4);
  const headers = [...table.querySelectorAll('th')].map(header => header.textContent);
  expect(headers).toEqual(['Form', 'Hosting', 'Used on', 'Description', ...projectColumns]);
  const expected = applicationFormRows().filter(form => form.hosting === 'External');
  expect([...table.querySelectorAll('tbody tr')].map(row => row.querySelector('td')?.textContent)).toEqual(expected.map(form => form.name));
  expect(table.textContent).toContain('Collects identity-verification responses to authenticate an existing member through LexisNexis integration.');
  expect(table.textContent).toContain('LexisNexis');
  expect(table.querySelector(`a[href*="site=${site}"]`)).not.toBeNull();
  expect(container.textContent).toContain('global template inventory');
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

it('opens Site-default page previews and follows exact field and ordered path references', async () => {
  await render('/admin-center/library/pages?site=ama-gi&q=membership');
  const table = await waitForTable('Pages');
  const row = table.querySelector('tbody tr')!;
  expect(new URL(row.querySelector<HTMLAnchorElement>('td:first-child a')!.href).searchParams.get('template')).toBe('single');
  expect(row.querySelector('a[href*="flow=consumer"][href*="stage=getting-started"]')).not.toBeNull();
  expect(row.querySelector('a[href*="view=entry-eligibility"]')).not.toBeNull();
  await click(row.querySelector<HTMLAnchorElement>('a[href*="/fields?"][href*="q=email"][href*="pages=membership"]')!);
  const fields = await waitForTable('Fields');
  expect([...fields.querySelectorAll('tbody tr td:first-child')].map(cell => cell.textContent)).toEqual(['email']);
  expect(fields.querySelector('a[href*="/validation?"][href*="q=email"][href*="pages=membership"]')).not.toBeNull();
  expect(container.querySelector('[aria-label$=" filters"]')).toBeNull();
});

it('keeps deferred forms and fields linked to Express approval and effective Site participation', async () => {
  await render('/admin-center/library/forms?site=asce&q=payment');
  let table = await waitForTable('Forms');
  const row = table.querySelector('tbody tr')!;
  expect(row.cells[0].textContent).toBe('Payment');
  expect(row.textContent).toContain('Optional');
  expect(row.querySelector('a[href*="q=payment&"]')?.textContent).toBe('Payment intake');
  await click(row.querySelector<HTMLAnchorElement>('a[href*="q=express-payment-collection"]')!);
  table = await waitForTable('Express records');
  await click(table.querySelector<HTMLAnchorElement>('a[href*="/fields?"][href*="pages=payment"]')!);
  const fields = await waitForTable('Fields');
  expect(fields.textContent).toContain('Express after approval');
  expect(new URLSearchParams(location().split('?')[1]).get('site')).toBe('asce');
  await render('/admin-center/library/forms?site=asce&pages=payment&projectState=Future&libraryTemplate=express');
  table = await waitForTable('Forms');
  expect([...table.querySelectorAll('tbody tr td:first-child')].map(cell => cell.textContent)).toEqual(['Payment']);
  expect(table.querySelector('a[href*="stage=after-submission"][href*="libraryTemplate=express"]')).not.toBeNull();
  await render('/admin-center/library/forms?site=asce-gi&q=payment');
  expect((await waitForTable('Forms')).textContent).toContain('Not used on this Site');
  expect(container.querySelector('[aria-label$=" filters"]')).toBeNull();
});

it('shows Home Quote placements in Multi-page and Express with no Single-page placement', async () => {
  for (const template of ['multi', 'single', 'express']) {
    await render(`/admin-center/library/fields?site=asce&pages=home&q=gender&libraryTemplate=${template}`);
    const entry = await waitForTable('Fields');
    expect(entry.textContent?.includes('Home eligibility card')).toBe(template !== 'single');
    expect(entry.textContent).not.toContain('Quote calculator drawer');
    await render(`/admin-center/library/fields?site=asce&pages=home&q=smoker&libraryTemplate=${template}`);
    const table = await waitForTable('Fields');
    expect(table.textContent?.includes('Quote calculator drawer')).toBe(template !== 'single');
    if (template === 'express') {
      await click(table.querySelector<HTMLAnchorElement>('a[href*="/validation?"][href*="pages=quote"]')!);
      expect((await waitForTable('Validation')).textContent).toContain('Quote drawer');
    }
  }
}, 60000);
