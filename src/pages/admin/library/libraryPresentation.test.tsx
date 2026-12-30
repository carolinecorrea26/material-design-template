import CommunicationsLibrary from './emails/CommunicationsLibrary';
import { renderToStaticMarkup } from 'react-dom/server';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { projectLibraryCatalog } from '../../../services/libraryCatalogService';
import ContentLibrary from './content/ContentLibrary';
import BrowseTable from '../../../components/docs/BrowseTable';
import ConfigurationsLibrary from './configurations/ConfigurationsLibrary';
import BusinessRulesLibrary from './rules/BusinessRulesLibrary';
import CoverageLibrary from './coverage/CoverageLibrary';
import SiteInformationLibrary from './overview/SiteInformationLibrary';
import FormulasLibrary from './rules/FormulasLibrary';
import RequirementChangesLibrary from './changes/RequirementChangesLibrary';
import UrlParametersLibrary from './configurations/UrlParametersLibrary';
import ValidationLibrary from './validation/ValidationLibrary';
import StoredFlowsLibrary from './flows/StoredFlowsLibrary';
import { configurationRows } from './configurations/configurationRows';
import { libraryRequirementRows } from './rules/libraryRequirementRows';
import { libraryImplementation } from './shared/libraryRecordColumns';
import { readSharedCatalogFile } from '../../../test/sharedCatalogFile';

const catalog = projectLibraryCatalog(readSharedCatalogFile());
vi.mock('./shared/LibraryCatalogContext', () => ({ useLibraryCatalog: () => catalog }));

it('keeps workbook citations out of all functional row text, including collapsed rows', () => {
  for (const scope of ['all', 'aafpins', 'asce']) {
    const requirements = libraryRequirementRows(catalog, scope);
    const sitePolicy = (site: string) => requirements.find(row => row.dataset === 'sitePolicies' && row.site === site)?.behavior;
    if (scope !== 'asce') expect(sitePolicy('aafpins')).toContain('Fixed Association: American Academy of Family Physicians');
    if (scope === 'all') expect(sitePolicy('isitrust')).toContain('Excluded Membership Associations: Association of Texas Professional Educators');
    const content = [
      ...configurationRows(catalog, scope).map(row => [row.name, row.description, row.owner === 'configurations' ? row.values : '', row.options, row.usedIn]),
      ...requirements.map(row => [row.name, row.behavior, row.hierarchy, libraryImplementation(row.implementation, row.dataset)]),
    ];
    expect(JSON.stringify(content).match(/.{0,55}(?:\bmcr\b|Master Client Requirements).{0,90}/gi) ?? []).toEqual([]);
  }
}, 60000);

it.each([
  ['content', ContentLibrary, ''], ['content with old definition filter', ContentLibrary, '&dataset=contentEntries'], ['content with old document filter', ContentLibrary, '&dataset=documentDefinitions'],
  ['configurations', ConfigurationsLibrary, ''], ['coverage settings', ConfigurationsLibrary, '&view=coverage&coverageView=settings&configurationSection=configurationSection-eligibility-by-product'],
  ['coverage review', ConfigurationsLibrary, '&view=coverage&coverageView=review&configurationSection=configurationSection-coverage-product-applicant-policy'], ['applicant settings', ConfigurationsLibrary, '&view=applicants&q=shared.profile.financialCalculations&table=configurationDefinitions'],
  ['email content', CommunicationsLibrary, ''], ['theme settings', ConfigurationsLibrary, '&view=theme'], ['contact settings', ConfigurationsLibrary, '&view=contacts'],
  ['validation', ValidationLibrary, ''], ['flows', StoredFlowsLibrary, ''],
  ['rules', BusinessRulesLibrary, ''], ['coverage', CoverageLibrary, ''], ['client information', SiteInformationLibrary, ''], ['URL parameters', UrlParametersLibrary, ''],
] as const)('keeps workbook provenance outside the rendered %s Library', async (label, Component, search) => {
  for (const siteKey of ['all', 'asce']) {
    const view = <MemoryRouter initialEntries={[`/?site=${siteKey}${search}`]}><Component siteKey={siteKey} /></MemoryRouter>;
    let html: string;
    // Email previews render their own HTML; use the browser renderer for that view.
    if (label === 'email content') {
      vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
      const host = document.createElement('div'), root = createRoot(host); document.body.append(host);
      try { await act(async () => root.render(view)); html = host.innerHTML; }
      finally { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); }
    } else html = renderToStaticMarkup(view);
    if (['coverage settings', 'coverage review', 'applicant settings'].includes(label)) expect(html).toContain('aria-label="Configurations"');
    expect(html.match(/.{0,60}(?:\bmcr\b|Master Client Requirements).{0,90}/gi) ?? []).toEqual([]);
  }
});

it.each(['all', 'asce'])('opens canonical email records from a flow reference (%s)', async siteKey => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const container = document.createElement('div'); document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={[`/?site=${siteKey}&flow=emails&q=resume-magic-link`]}><StoredFlowsLibrary siteKey={siteKey} /></MemoryRouter>));
    expect(container.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(container.textContent).toContain('Application resume request');
    expect(container.textContent).toContain('Advisor Continue follows the advisor identity rule.');
    expect(container.textContent).toContain('Use the same public confirmation for eligible, missing, expired, locked and ineligible applications.');
    expect(container.textContent).not.toContain('Application saved');
    expect(container.querySelector('a[href*="/tutorials/"]')).toBeNull();
  } finally { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); }
});

it('uses the same outlined table surface for linked and fixed Library tables', () => {
  const html = renderToStaticMarkup(<MemoryRouter initialEntries={['/?q=footer.terms-of-use-content.title&table=content']}>
    <ContentLibrary siteKey="asce" />
    <SiteInformationLibrary siteKey="asce" />
    <FormulasLibrary />
    <RequirementChangesLibrary />
  </MemoryRouter>);
  const host = document.createElement('div');
  host.innerHTML = html;
  for (const label of ['Content', 'Site information', 'Formulas', 'Requirement changes']) {
    const table = host.querySelector(`table[aria-label="${label}"]`);
    const surface = table?.closest<HTMLElement>('.MuiTableContainer-root.MuiPaper-outlined[role="region"]');
    expect(surface?.tabIndex, label).toBe(0);
    expect(surface?.getAttribute('aria-label'), label).toBe(`${label} table scroll area`);
  }
  const formulas = host.querySelector('table[aria-label="Formulas"]');
  expect(formulas?.querySelector('tbody .MuiChip-filled')).toBeTruthy();
});

it('keeps Library sorting functional alongside column resizing', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<BrowseTable wideLayout label="Resize check" rows={['Zulu', 'Alpha']} rowKey={row => row}
      columns={[{ id: 'name', label: 'Name', value: row => row }]} />));
    const lastHeader = host.querySelectorAll('thead th')[1];
    expect(getComputedStyle(lastHeader).position).toBe('sticky');
    const handle = host.querySelector<HTMLElement>('[aria-label="Resize Name column"]')!;
    await act(async () => handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(host.querySelector('col')?.style.width).toBe('168px');

    const sort = host.querySelector<HTMLElement>('thead .MuiTableSortLabel-root')!;
    await act(async () => sort.click());
    expect(host.querySelector('thead th')?.getAttribute('aria-sort')).toBe('ascending');
    expect(host.querySelector('tbody td')?.textContent).toBe('Alpha');
    expect(host.querySelector('col')?.style.width).toBe('168px');
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
