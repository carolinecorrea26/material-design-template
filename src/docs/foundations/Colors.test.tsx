import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@mui/material/styles';
import { afterEach, expect, it, vi } from 'vitest';
import { createAppTheme } from '../../app/theme';
import { Colors } from './Colors';
import { readSharedCatalog } from '../../persistence/sharedCatalog';
import { resolveCompiledEffectiveSite } from '../../domain/effectiveSite';
import { projectSiteConfiguration } from '../../domain/siteRequirements';
import { themeColorLabels } from '../../domain/configuration';

vi.mock('../../persistence/sharedCatalog', () => ({ readSharedCatalog: vi.fn() }));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('shows every Site’s effective colors and keeps the global palette fixed', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const catalog = { ...JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')), revision: 'color-test' };
  const legacySite = { ...catalog.data.sites[0], id: 'demo', key: 'demo', name: 'Demo' };
  vi.mocked(readSharedCatalog).mockResolvedValue({ ...catalog, data: { ...catalog.data, sites: [...catalog.data.sites, legacySite] } });
  const container = document.createElement('div'); document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<ThemeProvider theme={createAppTheme('purple')}><Colors /></ThemeProvider>));
    expect(container.textContent).toContain('Global palette');
    const table = container.querySelector('table')!;
    expect(table.querySelectorAll('tbody tr')).toHaveLength(catalog.data.sites.length);
    expect(table.querySelector('[data-site="demo"]')).toBeNull();
    expect([...table.querySelectorAll('thead th')].map(cell => cell.textContent)).toEqual(['Site', 'Theme', 'Theme color', 'Button color override']);
    for (const site of catalog.data.sites) {
      const config = projectSiteConfiguration(catalog.data, resolveCompiledEffectiveSite(catalog.data, site.key)).client.theme;
      const row = table.querySelector(`[data-site="${site.key}"]`)!;
      expect([...row.querySelectorAll('th, td')].map(cell => cell.textContent)).toEqual([
        site.key, config?.type === 'custom' ? 'Custom' : themeColorLabels[config?.preset ?? 'default'],
        createAppTheme(config).palette.primary.main, config?.primaryAction?.main ?? 'Uses theme color',
      ]);
    }
    for (const siteKey of ['waepa', 'waepagi']) {
      const row = table.querySelector(`[data-site="${siteKey}"]`)!;
      expect(row.textContent).toContain('#002c85');
      expect(row.textContent).toContain('#f1b435');
      expect(row.textContent).toContain('Custom');
      expect(row.querySelector('button')).toBeNull();
    }
    const globalOnly = container.cloneNode(true) as HTMLElement;
    globalOnly.querySelector('table')!.remove();
    expect(globalOnly.textContent).toContain('#0668ff');
    expect(globalOnly.textContent).not.toContain('#002c85');
    expect(globalOnly.textContent).not.toContain('#f1b435');
    expect(container.textContent).not.toContain('Reserved');
    expect(container.textContent).not.toContain('secondary.main');
    expect(container.textContent).toContain('text.secondary');
    expect(container.querySelector('button, a, .MuiAlert-root')).toBeNull();
    expect(container.textContent).not.toContain('Borders and applicant labels');
    expect(container.textContent).not.toContain('Support and next steps');
    for (const label of ['Support fill', 'Grouped content', 'Icon tint', 'Notice fill', 'Notice border', 'Status colors']) expect(container.textContent).not.toContain(label);
    for (const label of ['primary.main', 'primary.contrastText', 'background.paper', 'divider']) expect(container.textContent).toContain(label);
  } finally { await act(async () => root.unmount()); container.remove(); }
});

it('shows a Site color load error and retains the global palette', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.mocked(readSharedCatalog).mockRejectedValue(new Error('Unavailable'));
  const container = document.createElement('div'); document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<ThemeProvider theme={createAppTheme()}><Colors /></ThemeProvider>));
    expect(container.textContent).toContain('Site colors could not be loaded.');
    expect(container.textContent).toContain('#0668ff');
  } finally { await act(async () => root.unmount()); container.remove(); }
});
