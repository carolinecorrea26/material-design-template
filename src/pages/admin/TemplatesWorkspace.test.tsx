import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { projectLibraryCatalog, readLibraryCatalog, readLibraryIdentities, type LibraryCatalog } from '../../services/libraryCatalogService';
import TemplatesWorkspace from './TemplatesWorkspace';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';

vi.mock('../../services/libraryCatalogService', async importOriginal => ({
  ...await importOriginal<typeof import('../../services/libraryCatalogService')>(),
  readLibraryCatalog: vi.fn(),
  readLibraryIdentities: vi.fn(),
}));

const catalog = readSharedCatalogFile() as LibraryCatalog;
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.mocked(readLibraryIdentities).mockResolvedValue(catalog.data);
  vi.mocked(readLibraryCatalog).mockImplementation(async () => projectLibraryCatalog(catalog));
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const render = (path = '/admin-center/templates') =>
  act(async () => root.render(<MemoryRouter initialEntries={[path]}><TemplatesWorkspace /></MemoryRouter>));
const open = (name: string) => host.querySelector<HTMLElement>(`[aria-label="Open ${name} prototype"]`)!;
const href = (name: string) => new URL(open(name).getAttribute('href')!);

it('shows all templates before Site selection and uses the Library picker to launch the selected Site', async () => {
  await render();
  expect([...host.querySelectorAll('h2')].map(heading => heading.textContent)).toEqual(['Multi-page', 'Single-page', 'Express', 'Fast Track']);
  expect(open('Single-page').hasAttribute('disabled')).toBe(true);
  expect(href('Fast Track').pathname).toBe('/fast-track/index.html');
  expect(href('Fast Track').search).toBe('');

  await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Open"]')!.click());
  const ama = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(option => option.textContent === 'ama')!;
  const amaGi = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(option => option.textContent === 'ama-gi')!;
  expect(amaGi.closest('[role="group"]')).toBe(ama.closest('[role="group"]'));
  expect(amaGi.closest('[role="group"]')?.getAttribute('aria-label')).toBeTruthy();
  await act(async () => amaGi.click());
  expect(readLibraryCatalog).toHaveBeenCalledWith('ama-gi');

  for (const [name, template] of [['Multi-page', 'multi'], ['Single-page', 'single'], ['Express', 'express']]) {
    expect(href(name).searchParams.get('site')).toBe('ama-gi');
    expect(href(name).searchParams.get('template')).toBe(template);
    expect(open(name).getAttribute('target')).toBe('_blank');
  }
  expect(open('Single-page').closest('article')?.textContent).toContain('Site default');
  expect(open('Multi-page').closest('article')?.textContent).not.toContain('Site default');
  expect(href('Fast Track').search).toBe('');

  await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Preview Express"]')!.click());
  const preview = document.querySelector('iframe');
  expect(preview?.getAttribute('src')).toBe(href('Express').href);
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Express preview for ama-gi');
});

it('uses the embedded Fast Track demo in a standalone build', async () => {
  vi.stubEnv('VITE_STANDALONE_HTML', 'true');
  const createObjectURL = vi.fn().mockReturnValue('blob:fast-track-demo');
  vi.stubGlobal('URL', class extends URL { static createObjectURL = createObjectURL; static revokeObjectURL = vi.fn(); });
  const embedded = document.createElement('script');
  embedded.type = 'application/json';
  embedded.id = 'standalone-fast-track';
  embedded.textContent = JSON.stringify('<!doctype html><title>Fast Track demo</title>');
  document.body.append(embedded);
  try {
    await render();
    expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ type: 'text/html' }));
    expect(href('Fast Track').href).toBe('blob:fast-track-demo');
  } finally {
    embedded.remove();
  }
});
