import { renderToStaticMarkup } from 'react-dom/server';
import { GlobalEmailConfigurationTable, ClientEmailConfigurationTable } from './EmailConfigurationTable';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { freshStartSource } from '../../domain/freshStartCatalog';
import { resolveSiteSupportContact } from '../../data/siteSupport';
import { LibraryProjectContext } from '../../domain/libraryProjectState';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../../domain/prototypeLibrary';
import EmailTemplatesTable from './EmailTemplatesTable';
import { compileLibraryCatalog } from '../../services/libraryCatalogService';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';

afterEach(() => { installPrototypeLibrary(null); vi.unstubAllGlobals(); });

it('previews the current template even when a previously generated receipt is stored locally', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const stored = JSON.stringify([{ id: 'old-receipt', siteId: 'asce', type: 'receipt', subject: 'Old receipt subject', html: '<p>Superseded confirmation-only copy</p>' }]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'mockEmail:previews' ? stored : null, setItem: vi.fn(), removeItem: vi.fn() });
  installPrototypeLibrary(resolvePrototypeLibrary(readSharedCatalogFile().data, 'asce', 'current-email-template'));
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<MemoryRouter><EmailTemplatesTable siteId="asce" /></MemoryRouter>));
    expect([...host.querySelectorAll('th')].some(header => header.textContent === 'Recipient')).toBe(true);
    for (const [title, applicantFlows] of [
      ['Application saved', 'Consumer'],
      ['Application deleted', 'Consumer'],
      ['Application submitted', 'Consumer and Advisor'],
    ]) {
      const rows = [...host.querySelectorAll('tbody tr')].filter(row => row.querySelector('button')?.textContent === title);
      expect(rows.map(row => [...row.querySelectorAll('td')].slice(0, 2).map(cell => cell.textContent)))
        .toEqual([[applicantFlows, 'Applicant'], ['Advisor', 'Advisor']]);
    }
    const open = [...host.querySelectorAll('button')].find(button => button.textContent === 'Application submitted')!;
    await act(async () => open.click());
    const html = document.querySelector('iframe')!.getAttribute('srcdoc')!;
    expect(html).toContain('Dear Caroline Correa,');
    expect(html).toContain('Thank you for trusting American Society of Civil Engineers');
    expect(html).toContain('receipt-coverage-decision');
    expect(html).not.toContain('Superseded confirmation-only copy');
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it('renders global contact definitions and selected effective Site values from the supplied projection', () => {
  const raw = readSharedCatalogFile();
  const retiredKey = 'emailSupport.hideContactBox';
  const retiredDefinition = { label: 'Hide contact box', path: ['emailSupport', 'hideContactBox'], metadata: null };
  raw.data.configurationDefinitions.push({
    ...raw.data.configurationDefinitions[0],
    id: retiredKey,
    key: retiredKey,
    definition: retiredDefinition,
  });
  raw.data.configurationValues.push({
    ...raw.data.configurationValues[0],
    id: 'old-site-email-hide',
    key: 'old-site-email-hide',
    configurationKey: retiredKey,
    scope: 'site',
    siteKey: 'asce',
    hostingAssociationKey: null,
    value: true,
  });
  const catalog = { ...raw, revision: 'contacts' };
  const { data } = compileLibraryCatalog(catalog, 'asce');
  expect(data.configurationDefinitions.some(row => row.key === retiredKey)).toBe(false);
  expect(data.configurationValues.some(row => row.configurationKey === retiredKey)).toBe(false);
  const global = renderToStaticMarkup(<GlobalEmailConfigurationTable catalog={catalog} />);
  expect(global).toContain('Support override');
  expect(global).toContain('Contact override');
  expect(global).not.toContain('Hide contact box');
  expect(global).not.toContain('Technical support keeps');
  installPrototypeLibrary(resolvePrototypeLibrary(raw.data, 'waepa', 'another-site'));
  const html = renderToStaticMarkup(<ClientEmailConfigurationTable siteId="asce" catalog={catalog} />);
  const asce = resolvePrototypeLibrary(raw.data, 'asce', 'expected-contact');
  expect(html).toContain(asce.client.support.email);
  expect(html).not.toContain('support@waepa.org');
  expect(html).toContain('Inherited');
});

it('inherits contact defaults and applies an explicit Site override through the shared resolver', () => {
  const raw = readSharedCatalogFile();
  const rows = freshStartSource().siteApplication.asce.records.configurationValues;
  const length = rows.length;
  try {
    rows.push({ ...rows[0], id: 'test-email-override', key: 'test-email-override', configurationKey: 'emailSupport.supportOverride', value: { email: 'configured@example.test' } });
    const library = resolvePrototypeLibrary(raw.data, 'asce', 'overridden-email-contact');
    const contact = resolveSiteSupportContact('asce', library);
    expect(contact.email).toBe('configured@example.test');
    expect(contact.phone).toBeTruthy();
    const html = renderToStaticMarkup(<ClientEmailConfigurationTable siteId="asce" catalog={{ ...raw, revision: 'override' }} />);
    expect(html).toContain('configured@example.test');
    expect(html).toContain('Inherited');
  } finally { rows.splice(length); }
});

it('opens the shared Advisor Resume preview from a Future Express bookmark with the selected Site', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const raw = readSharedCatalogFile();
  const library = resolvePrototypeLibrary(raw.data, 'asce-gi', 'resume-email-link');
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/admin-center/library/emails?site=asce-gi&q=resume-magic-link&recipient=Advisor&projectState=Future&libraryTemplate=express']}>
      <LibraryProjectContext.Provider value={{ state: 'Future', template: 'express' }}>
        <EmailTemplatesTable siteId="asce-gi" library={library} assignments={raw.data.siteEmailTemplates} />
      </LibraryProjectContext.Provider>
    </MemoryRouter>));
    expect(host.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(host.textContent).toContain('Applicant or Advisor');
    expect(host.textContent).toContain('No Site assignment recorded');
    expect(host.querySelector('a[href*="q=resume-entry-and-privacy"]')?.getAttribute('href')).toContain('site=asce-gi');
    expect(host.querySelector('a[href*="view=resume"]')).not.toBeNull();
    expect(host.querySelector('input, select, [role="combobox"]')).toBeNull();
    const open = [...host.querySelectorAll('button')].find(button => button.textContent === 'Application resume request')!;
    await act(async () => open.click());
    const advisor = [...document.querySelectorAll<HTMLElement>('[aria-label="Preview recipient"] [role="tab"]')].find(tab => tab.textContent === 'Advisor');
    expect(advisor?.getAttribute('aria-selected')).toBe('true');
    const html = document.querySelector('iframe')!.getAttribute('srcdoc')!;
    expect(html).toContain('advisor-login?site=asce-gi&amp;template=express');
    expect(html).not.toContain('data-component="site-support"');
    expect(html).not.toContain('Dear Caroline Correa');
  } finally { await act(async () => root.unmount()); host.remove(); }
});

it.each(['consumer', 'advisor', 'receipt', 'consumer-submitted'])('finds one shared applicant receipt in the global Library for %s', query => {
  const html = renderToStaticMarkup(<MemoryRouter initialEntries={['/admin-center/library/emails?site=all&q=' + query]}>
    <EmailTemplatesTable siteId="all" />
  </MemoryRouter>);
  const view = new DOMParser().parseFromString(html, 'text/html');
  const submissions = [...view.querySelectorAll<HTMLTableRowElement>('tbody tr')].filter(row => row.cells[2].textContent?.includes('Application submitted'));
  expect(submissions.map(row => [row.cells[0].textContent, row.cells[1].textContent])).toEqual([
    ['Consumer and Advisor', 'Applicant'],
    ...(query === 'advisor' ? [['Advisor', 'Advisor']] : []),
  ]);
});

it('shows global subjects and resolves exact legacy template keys to one row', () => {
  const html = renderToStaticMarkup(<MemoryRouter initialEntries={['/admin-center/library/emails?site=all&q=purge-reminder']}>
    <LibraryProjectContext.Provider value={{ state: 'All', template: 'all' }}><EmailTemplatesTable siteId="all" /></LibraryProjectContext.Provider>
  </MemoryRouter>);
  const view = new DOMParser().parseFromString(html, 'text/html');
  expect(view.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(view.querySelector('tbody')?.textContent).toContain('Your insurance application progress');
  expect(view.querySelector('tbody td')?.textContent).toBe('Consumer');
  expect(view.querySelector('iframe')).toBeNull();
});
