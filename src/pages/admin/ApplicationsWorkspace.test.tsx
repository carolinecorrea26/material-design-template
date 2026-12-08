import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { installPrototypeLibrary, resolveCompiledPrototypeLibrary } from '../../domain/prototypeLibrary';
import { projectLibraryCatalog, readLibraryCatalog, type LibraryCatalog } from '../../services/libraryCatalogService';
import { foundationRepositories } from '../../repositories/foundations';
import { applicationService } from '../../services/applicationService';
import type { Application } from '../../persistence/types';
import ApplicationsWorkspace from './ApplicationsWorkspace';

vi.mock('../../services/libraryCatalogService', async original => ({
  ...await original<typeof import('../../services/libraryCatalogService')>(), readLibraryCatalog: vi.fn(),
}));
vi.mock('../../repositories/foundations', () => ({ foundationRepositories: { sites: { list: vi.fn() }, associationEntities: { list: vi.fn() } } }));
vi.mock('../../services/applicationService', () => ({ applicationService: { getApplications: vi.fn() } }));
vi.mock('../../persistence/client', () => ({ persistence: { list: async () => [] } }));

it('shows effective coverage names on each Site and groups applicants under the same coverage in the list', async () => {
  const catalog = projectLibraryCatalog(JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')) as LibraryCatalog);
  const applicant = resolveCompiledPrototypeLibrary(catalog.data, 'asce', 'current');
  const termLife = applicant.products.find(product => product.id === 'li-term')!.name;
  const amagi = resolveCompiledPrototypeLibrary(catalog.data, 'amagi', 'current');
  const medicalStudentLife = amagi.products.find(product => product.id === 'li-term')!.name;
  const disability = amagi.products.find(product => product.id === 'di-short-term')!.name;
  expect(medicalStudentLife).not.toBe(termLife);
  const application = { status: 'Pending TPA Review', currentActionOwnerType: 'TPA', currentActionOwnerId: null,
    productKey: 'li-term', updatedAt: '2026-12-07', createdAt: '2026-12-07', submittedAt: '2026-12-07', deletedAt: null } as const;
  const records: Application[] = [
    { ...application, id: 'asce-record', applicationNumber: 'APP-1', siteId: 'asce' },
    { ...application, id: 'amagi-record', applicationNumber: 'APP-2', siteId: 'amagi', coverages: [
      { productKey: 'li-term', applicant: 'member', amount: 100000 },
      { productKey: 'di-short-term', applicant: 'member', amount: 500 },
    ] },
    { ...application, id: 'asce-multi', applicationNumber: 'APP-3', siteId: 'asce', coverages: [
      { productKey: 'li-term', applicant: 'member', amount: 200000 },
      { productKey: 'li-term', applicant: 'spouse', amount: 50000 },
    ] },
  ];
  vi.mocked(readLibraryCatalog).mockResolvedValue(catalog);
  vi.mocked(foundationRepositories.sites.list).mockResolvedValue(catalog.data.sites);
  vi.mocked(foundationRepositories.associationEntities.list).mockResolvedValue(catalog.data.associationEntities);
  vi.mocked(applicationService.getApplications).mockResolvedValue(records);
  applicant.products.find(product => product.id === 'li-term')!.name = 'Old prototype product name';
  installPrototypeLibrary(applicant);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/admin-center/applications']}><Routes>
      <Route path="/admin-center/applications/:applicationId?" element={<ApplicationsWorkspace />} />
    </Routes></MemoryRouter>));
    const rows = host.querySelectorAll<HTMLTableRowElement>('tbody tr');
    expect([...rows].map(row => row.cells[2].textContent)).toEqual([termLife, `${medicalStudentLife}, ${disability}`, termLife]);
    await act(async () => rows[2].querySelector('a')!.click());
    expect(host.querySelector('h1')?.textContent).toBe('APP-3');
    expect([...host.querySelectorAll('li')].map(row => row.textContent)).toEqual([`${termLife} · Member · $200,000`, `${termLife} · Spouse · $50,000`]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    installPrototypeLibrary(null);
    vi.unstubAllGlobals();
  }
});
