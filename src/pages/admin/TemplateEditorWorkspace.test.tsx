import { act } from 'react';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL as FileURL } from 'node:url';
import { MemoryRouter } from 'react-router-dom';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PortalUserContext } from '../../admin/AccountContext';
import { openTemplateEditor, type TemplateEditorData } from '../../services/templateEditor';
import { readLibraryCatalog, type LibraryCatalog } from '../../services/libraryCatalogService';
import TemplateEditorWorkspace from './TemplateEditorWorkspace';

vi.mock('../../services/templateEditor', () => ({
  openTemplateEditor: vi.fn(),
  templateEditorRequest: vi.fn(),
}));
vi.mock('../../services/libraryCatalogService', () => ({ readLibraryCatalog: vi.fn() }));

const catalog: LibraryCatalog = {
  ...JSON.parse(readFileSync(fileURLToPath(new FileURL('../../../public/catalog/portal.json', import.meta.url)), 'utf8')),
  revision: 'revision',
};

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.mocked(readLibraryCatalog).mockResolvedValue(catalog);
});
afterEach(() => { vi.unstubAllGlobals(); vi.resetAllMocks(); });

const user = { id: 'admin', email: 'admin@example.test', displayName: 'Portal Admin', roleKey: 'portal-admin' as const, siteKeys: [] };
const data: TemplateEditorData = {
  revision: 'revision',
  sites: [{ key: 'asce', name: 'ASCE' }, { key: 'amagi', name: 'AMA-GI' }],
  values: {
    continue: { global: { effective: 'Continue', assigned: 'Continue' } },
    'contact-title': {
      global: { effective: 'Your preferred contact', assigned: 'Your preferred contact' },
      asce: { effective: 'Your preferred contact', assigned: null },
      'amagi': { effective: 'Contact preferences', assigned: 'Contact preferences' },
    },
    'term-life-adult-maximum': { global: { effective: '1000000', assigned: '1000000' }, asce: { effective: '1000000', assigned: null } },
    'beneficiary-dialog': { global: { effective: 'Add Beneficiary', assigned: 'Add Beneficiary' } },
  },
  drafts: [],
};

const editor = (search = '') => <MemoryRouter initialEntries={[`/admin-center/template-editor${search}`]}>
  <PortalUserContext.Provider value={user}><TemplateEditorWorkspace /></PortalUserContext.Provider>
</MemoryRouter>;

const clickLink = async (host: HTMLElement, name: string) => {
  const link = [...host.querySelectorAll<HTMLAnchorElement>('a')].find(entry => entry.textContent?.startsWith(name));
  expect(link, name).toBeDefined();
  await act(async () => link!.click());
  return link!;
};

it('shows the loading indicator until editor data is ready and retains the current view during a refresh', async () => {
  const initial = Promise.withResolvers<TemplateEditorData>();
  const refresh = Promise.withResolvers<TemplateEditorData>();
  vi.mocked(openTemplateEditor).mockReturnValueOnce(initial.promise).mockReturnValueOnce(refresh.promise);
  const node = document.createElement('div');
  document.body.append(node);
  const root = createRoot(node);
  const loadingLabels = () => [...node.querySelectorAll('[role="status"]')].map(status => status.getAttribute('aria-label'));
  try {
    await act(async () => root.render(editor()));
    expect(node.querySelector('h1')?.textContent).toBe('Template & Site Editor');
    expect(loadingLabels()).toEqual(['Loading Site map']);
    expect(node.querySelector('[role="status"] [role="progressbar"]')).not.toBeNull();

    await act(async () => initial.resolve(data));
    expect(loadingLabels()).toEqual([]);
    expect(node.querySelector('section[aria-label="Ask to edit"]')).toBeNull();

    await clickLink(node, 'Drafts & releases');
    const refreshButton = [...node.querySelectorAll('button')].find(button => button.textContent === 'Refresh')!;
    await act(async () => refreshButton.click());
    expect(refreshButton.disabled).toBe(true);
    expect(node.textContent).toContain('Open a draft or release');
    expect(loadingLabels()).not.toContain('Loading Site map');

    await act(async () => refresh.resolve(data));
    expect(refreshButton.disabled).toBe(false);
  } finally {
    await act(async () => root.unmount());
    node.remove();
  }
});

it('shows effective support fields in contact order with their assignment scope', async () => {
  vi.mocked(openTemplateEditor).mockResolvedValue(data);
  const node = document.createElement('div');
  document.body.append(node);
  const root = createRoot(node);
  try {
    await act(async () => root.render(editor('?site=asce&map=identity/support')));
    expect([...node.querySelectorAll('dt')].map(term => term.textContent)).toEqual([
      'Address', 'Administrator phone', 'Applicant support phone', 'Email', 'Website', 'Phone hours',
    ]);
    const details = [...node.querySelectorAll('dd')];
    expect(details[0].textContent).toContain('1200 E. Glen Avenue');
    expect(details[0].textContent).toContain('Site assignment');
    expect(details[1].textContent).toContain('(800) 650-2723');
    expect(details[2].textContent).toContain('(888) 554-7255');
  } finally {
    await act(async () => root.unmount());
    node.remove();
  }
});


it('opens the Site map, reveals Contact settings after the preview, and retains the record across Sites', async () => {
  vi.mocked(openTemplateEditor).mockResolvedValue(data);
  const node = document.createElement('div');
  document.body.append(node);
  const root = createRoot(node);
  try {
    await act(async () => root.render(editor('?site=asce')));
    expect(node.querySelector<HTMLInputElement>('input[role="combobox"]')?.value).toBe('asce');
    expect(node.querySelector('h2')?.textContent).toBe('Site map');
    for (const title of ['Application journey', 'Products & eligibility', 'Site identity & support']) expect(node.textContent).toContain(title);
    expect(node.textContent).not.toContain('Your application details');
    await clickLink(node, 'Application journey');
    expect([...node.querySelectorAll('a')].slice(2).map(link => link.textContent)).toEqual([
      'Getting started', 'Choose your coverage', 'Your application details', 'Review your application', 'E-sign and submit',
    ]);
    expect(node.textContent).not.toContain('Beneficiary');
    await clickLink(node, 'Your application details');
    expect(node.textContent).toContain('Beneficiary');
    expect(node.textContent).not.toContain('Contact page title');
    await clickLink(node, 'Contact');
    const preview = node.querySelector<HTMLIFrameElement>('iframe[title="Contact applicant preview"]')!;
    expect(new URL(preview.src).searchParams.get('site')).toBe('asce');
    expect(new URL(preview.src).searchParams.get('template')).toBe(catalog.data.sites.find(row => row.key === 'asce')!.templateType);
    expect(node.textContent).toContain('Business / Employer Information');
    expect(node.querySelector('section[aria-label="Setting details"]')).toBeNull();
    await clickLink(node, 'Contact page title');
    expect(node.querySelector('section[aria-label="Setting details"]')?.textContent).toContain('Inherited');

    await act(async () => node.querySelector<HTMLButtonElement>('button[aria-label="Open"]')!.click());
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(entry => entry.textContent === 'amagi')!;
    expect(option.closest('ul')?.previousElementSibling?.textContent).toBe('AMA');
    await act(async () => option.click());
    expect(node.querySelector('h2')?.textContent).toBe('Contact page title');
    expect(node.querySelector('section[aria-label="Setting details"]')?.textContent).toContain('Overridden');
    expect(node.querySelector('section[aria-label="Setting details"]')?.textContent).toContain('Contact preferences');
    expect(new URL(node.querySelector('iframe')!.src).searchParams.get('site')).toBe('amagi');
    expect(new URL(node.querySelector('iframe')!.src).searchParams.get('template')).toBe('single');
  } finally {
    await act(async () => root.unmount());
    node.remove();
  }
});

it('opens the identical Term Life limit from the product and its Coverage page', async () => {
  vi.mocked(openTemplateEditor).mockResolvedValue(data);
  const node = document.createElement('div');
  document.body.append(node);
  const root = createRoot(node);
  try {
    await act(async () => root.render(editor('?site=asce')));
    await clickLink(node, 'Products & eligibility');
    const productName = catalog.data.products.find(row => row.key === 'li-term')!.definition.name;
    await clickLink(node, productName);
    await clickLink(node, 'Coverage limits');
    const productLink = await clickLink(node, 'Maximum for members and spouses');
    const form = node.querySelector('section[aria-label="Setting details"]');
    expect(form?.textContent).toContain('$1,000,000');
    expect(form?.querySelector('input[inputmode="numeric"]')).not.toBeNull();

    await clickLink(node, 'Site map');
    await clickLink(node, 'Application journey');
    await clickLink(node, 'Choose your coverage');
    await clickLink(node, 'Coverage');
    const pageLink = await clickLink(node, `${productName} coverage limits`);
    expect(pageLink.href).toBe(productLink.href);
    expect(node.querySelector('section[aria-label="Setting details"]')?.textContent).toBe(form?.textContent);
  } finally {
    await act(async () => root.unmount());
    node.remove();
  }
});
