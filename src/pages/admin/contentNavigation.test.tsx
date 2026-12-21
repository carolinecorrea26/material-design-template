import { readFileSync } from 'node:fs';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import PortalLibrary from './PortalLibrary';
import { projectLibraryCatalog } from '../../services/libraryCatalogService';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';

const catalog = projectLibraryCatalog(readSharedCatalogFile());
vi.mock('./library/LibraryCatalogContext', () => ({ useLibraryCatalog: () => catalog, LibraryCatalogProvider: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../services/libraryCatalogService', async importOriginal => ({
  ...await importOriginal<typeof import('../../services/libraryCatalogService')>(),
  readLibraryIdentities: async () => catalog.data,
}));

it.each(['all', 'asce'])('shows unified Content and a separate Emails destination (%s)', async site => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<ThemeProvider theme={createTheme()}><MemoryRouter initialEntries={[`/admin-center/library/content?site=${site}&dataset=documentDefinitions`]}><Routes><Route path="/admin-center/library/:domainId" element={<PortalLibrary />} /></Routes></MemoryRouter></ThemeProvider>));
    const tabs = () => [...host.querySelectorAll<HTMLElement>('[aria-label="Portal Library domains"] [role="tab"]')];
    expect(tabs().find(tab => tab.textContent === 'Content')?.getAttribute('aria-selected')).toBe('true');
    expect(host.querySelector('[aria-label="Content views"]')).toBeNull();
    const documents = host.querySelector('section[aria-label="Documents"]')!;
    expect(documents.textContent).toContain('Product brochures');
    const brochures = [...documents.querySelectorAll('button')].find(button => button.textContent === 'Product brochures')!;
    await act(async () => brochures.click());
    expect(host.querySelector('table[aria-label="Product brochures"]')).not.toBeNull();
    expect(host.querySelector('[aria-label$=" filters"]')).toBeNull();
    expect(host.textContent).not.toContain('Definitions');
    const emails = tabs().find(tab => tab.textContent === 'Emails')!;
    expect(emails.getAttribute('href')).toBe(`/admin-center/library/emails?site=${site}`);
    await act(async () => emails.click());
    await vi.waitFor(() => expect(tabs().find(tab => tab.textContent === 'Emails')?.getAttribute('aria-selected')).toBe('true'), { timeout: 10000 });
    expect(host.querySelector('table[aria-label="Email templates"]')).not.toBeNull();
    expect(host.querySelector('table[aria-label="Product brochures"]')).toBeNull();
  } finally { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); }
});

it.each(['all', 'asce'])('shows the source record and real dialog usage next to the content (%s)', async site => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<ThemeProvider theme={createTheme()}><MemoryRouter initialEntries={[`/admin-center/library/content?site=${site}&q=footer.terms-of-use-content.title`]}><Routes><Route path="/admin-center/library/:domainId" element={<PortalLibrary />} /></Routes></MemoryRouter></ThemeProvider>));
    const table = host.querySelector('table[aria-label="Content"]')!;
    expect(table.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(table.textContent).toContain('Site footer › Terms of Use dialog');
    expect(table.textContent).toContain('After opening Terms of Use');
    expect(table.querySelector(`a[href="/admin-center/library/components?site=${site}&q=AppFooter&table=components"]`)).not.toBeNull();
    const headings = [...table.querySelectorAll('thead th')].map(cell => cell.textContent);
    const value = site === 'all' ? 'Global value' : 'Effective Site value';
    expect(headings).toContain(value);
    expect(headings.indexOf(value)).toBeLessThan(headings.indexOf('Used in'));
    const details = table.querySelector('details')!;
    expect(details.open).toBe(false);
    await act(async () => details.querySelector('summary')!.click());
    expect(details.open).toBe(true);
    expect(details.textContent).toContain('requirements/global/content/application.json');
    expect(details.textContent).toContain('footer.terms-of-use-content.title');
  } finally { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); }
});

async function withLibrary(path: string, inspect: (host: HTMLDivElement) => Promise<void>) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<ThemeProvider theme={createTheme()}><MemoryRouter initialEntries={[path]}><Routes><Route path="/admin-center/library/:domainId" element={<PortalLibrary />} /></Routes></MemoryRouter></ThemeProvider>));
    await inspect(host);
  } finally { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); }
}

it('opens relevant wording from an ordered path and preserves the route when Site changes', async () => {
  await withLibrary('/admin-center/library/rules?site=asce&view=start-new&projectState=Future&libraryTemplate=express', async host => {
    const nav = host.querySelector('[aria-label="Content for this ordered path"]')!;
    const wording = [...nav.querySelectorAll('a')].find(link => link.textContent === 'Home wording')!;
    const filters = new URLSearchParams(wording.search);
    expect(filters.get('usedInPage')).toBe('home');
    expect(filters.has('projectState')).toBe(false);
    expect(filters.has('libraryTemplate')).toBe(false);
    await act(async () => wording.click());
    expect(host.querySelector('table[aria-label="Content"] tbody tr')?.textContent).not.toContain('No content found');
    await vi.waitFor(() => expect(host.querySelector('[aria-label="Site scope selector"]')).not.toBeNull());
    const site = host.querySelector('[aria-label="Site scope selector"]')!;
    expect(host.querySelectorAll('input[role="combobox"]')).toHaveLength(1);
    expect(host.querySelector('[aria-label="Content filters"]')).toBeNull();
    await act(async () => site.querySelector<HTMLButtonElement>('button[aria-label="Open"]')!.click());
    const abe = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(option => option.textContent === 'abe')!;
    await act(async () => abe.click());
    expect(host.querySelector('input[role="combobox"]')?.getAttribute('value')).toBe('abe');
    const back = host.querySelector<HTMLAnchorElement>('a[href="/admin-center/library/rules?site=abe&view=start-new"]')!;
    await act(async () => back.click());
    expect(host.querySelector('[aria-labelledby="start-application-paths"]')).not.toBeNull();
  });
});

it('opens intake and Express post-approval from the same wording record and keeps disabled Site status', async () => {
  await withLibrary('/admin-center/library/content?site=asce-gi&usedInPage=payment&q=payment.notes&table=content', async host => {
    const row = host.querySelector('table[aria-label="Content"] tbody')!;
    expect(row.querySelectorAll('tr')).toHaveLength(1);
    expect(row.textContent).toContain('Disabled for this Site');
    const intake = row.querySelector<HTMLAnchorElement>('a[href*="q=payment&"]')!;
    expect(intake.textContent).toBe('Payment intake');
    expect(new URLSearchParams(intake.search).get('projectState')).toBe('Current');
    const approval = row.querySelector<HTMLAnchorElement>('a[href*="q=express-payment-collection"]')!;
    expect(approval.textContent).toBe('Payment after approval');
    expect(new URLSearchParams(approval.search).get('libraryTemplate')).toBe('express');
    await act(async () => approval.click());
    expect(host.querySelector('table[aria-label="Express records"]')?.textContent).toContain('Payment after approval');
  });
});

it('keeps Express Receipt wording with the shared Receipt while omitting intake-only payment copy', async () => {
  await withLibrary('/admin-center/library/content?site=asce&usedInPage=receipt&projectState=All&libraryTemplate=express&table=content', async host => {
    const table = host.querySelector('table[aria-label="Content"]')!;
    expect(table.textContent).toContain('Track your submitted application in Applicant Admin.');
    expect(table.textContent).not.toContain('Key: receipt.document-download-labels.payment');
    expect(table.textContent).not.toContain('Key: receipt.payment-notice');
    const receipt = table.querySelector<HTMLAnchorElement>('a[href*="q=receipt&"][href*="libraryTemplate=express"]')!;
    await act(async () => receipt.click());
    expect(host.querySelector('table[aria-label="Pages"] tbody tr')?.textContent).toContain('Receipt');
  });
});
