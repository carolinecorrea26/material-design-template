import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { projectLibraryCatalog } from '../../../services/libraryCatalogService';
import { LibraryProjectContext, type ProjectScope } from '../../../domain/libraryProjectState';
vi.mock('./LibraryCatalogContext', () => ({ useLibraryCatalog: () => catalog }));
import BusinessRulesLibrary from './BusinessRulesLibrary';
import { readSharedCatalogFile } from '../../../test/sharedCatalogFile';

const catalog = projectLibraryCatalog(readSharedCatalogFile());
function table(layout: string | undefined, query: string, siteKey = 'asce', applicant?: string, scope: ProjectScope | null = null, filters: Record<string, string> = {}) {
  const search = new URLSearchParams({ ...filters, q: query, ...(layout ? { templates: layout } : {}), ...(applicant ? { applicant } : {}) });
  const html = renderToStaticMarkup(<MemoryRouter initialEntries={[`/library?${search}`]}><LibraryProjectContext.Provider value={scope}><BusinessRulesLibrary siteKey={siteKey} /></LibraryProjectContext.Provider></MemoryRouter>);
  return new DOMParser().parseFromString(html, 'text/html').querySelector('tbody')!.textContent;
}
it('filters by layout while retaining shared rules and global layout definitions under the Site filter', async () => {
  const single = 'form-single-page-layout';
  expect(table(undefined, single)).toContain('Use the shared application pages in the Single-page layout');
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(table('Single page', single)).toContain('Single-page');
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(table('Multi page', single)).toContain('No business rules match these filters.');
  for (const layout of ['Single page', 'Multi page']) {
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(table(layout, 'effective-site-configuration-resolution')).toContain('Multi-page / Single-page / Express');
  }
}, 60000);

it('shows Site-scoped Beneficiary and Important Notice assignments in Business rules', async () => {
  expect(table(undefined, 'Beneficiary designation note', 'csea')).toContain('this AD&D insurance coverage');
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(table(undefined, 'Beneficiary designation note', 'aafpins', 'Spouse', { state: 'All', template: 'express' })).toContain('Member, Spouse');
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(table(undefined, 'Important Notice link', 'abe', undefined, null, { pages: 'review', status: 'Destination pending' })).toContain('Destination pending');
}, 60000);
