import { act, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AccountContext } from '../../admin/AccountContext';
import type { MockAuthStatus } from '../../mock/client';
import AdminCenterShell from './AdminCenterShell';
vi.mock('./MockAdminGate', () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), clear: () => storage.clear() });
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const status = { username: 'reviewer', displayName: 'Reviewer', email: '', canManageAccounts: false, canEdit: false } as MockAuthStatus;
it('shows the Home and Future groups on desktop and mobile while retaining sidebar controls', async () => {
  const node = document.createElement('div'); document.body.append(node); const root = createRoot(node);
  const signOut = vi.fn();
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/admin-center/library']}><AccountContext.Provider value={{ status, refresh: async () => {}, changePassword: vi.fn(), signOut }}><Routes><Route path="/admin-center/*" element={<AdminCenterShell />} /></Routes></AccountContext.Provider></MemoryRouter>));
    const navigation = node.querySelectorAll('nav');
    expect(navigation).toHaveLength(2);
    for (const nav of navigation) {
      const groups = [...nav.querySelectorAll('[role="group"]')];
      const labels = groups.map(group => [...group.querySelectorAll('a')].map(link => link.getAttribute('aria-label') ?? link.textContent));
      expect(groups.map(group => group.getAttribute('aria-label'))).toEqual(['Home', 'Future']);
      expect(labels).toEqual([
        ['Portal', 'Templates', 'Library', 'Storybook'],
        ['Applicant Admin', 'Filing', 'Tutorials', 'Site Builder', 'URL Parameter Builder'],
      ]);
      expect(nav.querySelector('a[aria-current="location"]')?.getAttribute('href')).toBe('/admin-center/library');
    }
    expect(node.querySelector('[aria-label="Account menu"]')).toBeNull();
    await act(async () => node.querySelector<HTMLButtonElement>('button[aria-label="Collapse sidebar"]')!.click());
    expect(localStorage.getItem('adminRailCollapsed')).toBe('true');
    expect(node.querySelector('nav a[aria-label="Library"]')).not.toBeNull();
    const separator = node.querySelector('[role="separator"]')!;
    await act(async () => separator.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(localStorage.getItem('adminRailCollapsed')).toBe('false');
    expect(signOut).not.toHaveBeenCalled();
  } finally { await act(async () => root.unmount()); node.remove(); }
});

it.each(['', 'true'])('opens the Portal, Templates, and both Future builders with mock mode set to %j', async mock => {
  vi.stubEnv('VITE_MOCK_PLATFORM_ENABLED', mock);
  const node = document.createElement('div');
  document.body.append(node);
  const root = createRoot(node);
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/admin-center/library']}>
      <Routes><Route path="/admin-center" element={<AdminCenterShell />}>
        <Route path="library" element={<h1>Library workspace</h1>} />
        <Route path="sites" element={<h1>Sites workspace</h1>} />
        <Route path="templates" element={<h1>Templates workspace</h1>} />
        <Route path="site-builder" element={<h1>Site Builder workspace</h1>} />
        <Route path="url-parameter-builder" element={<h1>URL Parameter Builder workspace</h1>} />
      </Route></Routes>
    </MemoryRouter>));
    const portalLink = node.querySelector<HTMLAnchorElement>('nav [aria-label="Home"] a[aria-label="Portal"]');
    expect(portalLink?.getAttribute('href')).toBe('/admin-center/sites');
    await act(async () => portalLink!.click());
    expect(node.querySelector('h1')?.textContent).toBe('Sites workspace');
    const templatesLink = node.querySelector<HTMLAnchorElement>('nav [aria-label="Home"] a[aria-label="Templates"]');
    expect(templatesLink?.getAttribute('href')).toBe('/admin-center/templates');
    await act(async () => templatesLink!.click());
    expect(node.querySelector('h1')?.textContent).toBe('Templates workspace');
    const builderLink = node.querySelector<HTMLAnchorElement>('nav [aria-label="Future"] a[aria-label="Site Builder"]');
    expect(builderLink?.getAttribute('href')).toBe('/admin-center/site-builder');
    await act(async () => builderLink!.click());
    expect(node.querySelector('h1')?.textContent).toBe('Site Builder workspace');
    const urlBuilderLink = node.querySelector<HTMLAnchorElement>('nav [aria-label="Future"] a[aria-label="URL Parameter Builder"]');
    expect(urlBuilderLink?.getAttribute('href')).toBe('/admin-center/url-parameter-builder');
    await act(async () => urlBuilderLink!.click());
    expect(node.querySelector('h1')?.textContent).toBe('URL Parameter Builder workspace');
  } finally { await act(async () => root.unmount()); node.remove(); }
});

it('keeps Admin navigation available while the selected workspace loads', async () => {
  let finish!: () => void;
  const DeferredWorkspace = lazy(() => new Promise<{ default: () => React.ReactNode }>(resolve => {
    finish = () => resolve({ default: () => <h1>Library workspace</h1> });
  }));
  const node = document.createElement('div');
  document.body.append(node);
  const root = createRoot(node);
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/admin-center/library']}>
      <Routes><Route path="/admin-center" element={<AdminCenterShell />}>
        <Route path="library" element={<DeferredWorkspace />} />
      </Route></Routes>
    </MemoryRouter>));
    expect(node.querySelector('nav a[aria-label="Library"]')).not.toBeNull();
    expect(node.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe('Loading page');
    expect(node.querySelector('[role="status"] [role="progressbar"]')).not.toBeNull();
    await act(async () => finish());
    expect(node.querySelector('h1')?.textContent).toBe('Library workspace');
    expect(node.querySelector('[role="status"]')).toBeNull();
  } finally { await act(async () => root.unmount()); node.remove(); }
});

it('opens the Admin Center home from its own route and the header, and still redirects unavailable workspaces', async () => {
  vi.stubEnv('VITE_MOCK_PLATFORM_ENABLED', '');
  const node = document.createElement('div');
  document.body.append(node);
  const root = createRoot(node);
  const shell = (path: string) => <MemoryRouter key={path} initialEntries={[path]}>
    <Routes><Route path="/admin-center" element={<AdminCenterShell />}>
      <Route index element={<h1>Admin home</h1>} />
      <Route path="library" element={<h1>Library workspace</h1>} />
      <Route path="changes" element={<h1>Changes workspace</h1>} />
    </Route></Routes>
  </MemoryRouter>;
  try {
    await act(async () => root.render(shell('/admin-center')));
    expect(node.querySelector('h1')?.textContent).toBe('Admin home');
    await act(async () => root.render(shell('/admin-center/library')));
    const home = node.querySelector<HTMLAnchorElement>('header a[href="/admin-center"]')!;
    expect(home.textContent).toContain('Administration Center');
    await act(async () => home.click());
    expect(node.querySelector('h1')?.textContent).toBe('Admin home');
    await act(async () => root.unmount());
    const redirected = createRoot(node);
    await act(async () => redirected.render(shell('/admin-center/changes')));
    expect(node.querySelector('h1')?.textContent).toBe('Library workspace');
    await act(async () => redirected.unmount());
  } finally { node.remove(); }
});
