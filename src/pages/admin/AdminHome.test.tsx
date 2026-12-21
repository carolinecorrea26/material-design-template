import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import AdminCenterShell from '../../components/admin/AdminCenterShell';
import { readLibraryIdentities } from '../../services/libraryCatalogService';
import AdminHome from './AdminHome';
import { libraryTabs } from './library/libraryDomains';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';

vi.mock('../../services/libraryCatalogService', async importOriginal => ({
  ...await importOriginal<typeof import('../../services/libraryCatalogService')>(),
  readLibraryIdentities: vi.fn(),
}));
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubEnv('VITE_MOCK_PLATFORM_ENABLED', '');
  vi.mocked(readLibraryIdentities).mockResolvedValue(readSharedCatalogFile().data);
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it('opens Library areas for the global template or a chosen Site without linking to unavailable workspaces', async () => {
  const node = document.createElement('div');
  document.body.append(node);
  const root = createRoot(node);
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/admin-center']}>
      <Routes><Route path="/admin-center" element={<AdminCenterShell />}><Route index element={<AdminHome />} /></Route></Routes>
    </MemoryRouter>));
    await vi.waitFor(() => expect(node.querySelector('nav[aria-label="Portal Library areas"]')).not.toBeNull(), { timeout: 10000 });
    const areas = () => [...node.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Portal Library areas"] a')];
    expect(areas().map(link => link.querySelector('p')?.textContent)).toEqual(libraryTabs.map(tab => tab.label));
    expect(areas().find(link => link.textContent?.startsWith('Rules'))?.getAttribute('href')).toBe('/admin-center/library/rules?site=all');
    expect(node.querySelector('main a[href^="/admin-center/changes"], main a[href^="/admin-center/releases"], main a[href^="/admin-center/analytics"]')).toBeNull();

    await vi.waitFor(() => expect(node.querySelector('[aria-label="Site scope selector"] button[aria-label="Open"]')).not.toBeNull(), { timeout: 10000 });
    await act(async () => node.querySelector<HTMLElement>('[aria-label="Site scope selector"] button[aria-label="Open"]')!.click());
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(option => option.textContent === 'asce')!.click());
    expect(areas().find(link => link.textContent?.startsWith('Fields'))?.getAttribute('href')).toBe('/admin-center/library/fields?site=asce');
    expect([...node.querySelectorAll<HTMLAnchorElement>('main a')].find(link => link.textContent === 'Open Site overview')?.getAttribute('href'))
      .toBe('/admin-center/library/overview?site=asce');
  } finally { await act(async () => root.unmount()); node.remove(); }
});
