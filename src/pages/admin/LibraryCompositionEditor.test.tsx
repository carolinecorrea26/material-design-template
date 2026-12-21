import { webcrypto } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { validateSharedCatalog } from '../../persistence/sharedCatalog';
import { createLibraryDraft, editDraftPageRequirement, editDraftParticipation, sitePageRequirementOptions, type LibraryDraft } from '../../domain/libraryDraft';
import LibraryCompositionEditor from './LibraryCompositionEditor';
import { freshStartSource } from '../../domain/freshStartCatalog';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';
import { publishedCatalogRepository } from '../../test/publishedCatalogRepository';

const catalog = validateSharedCatalog(readSharedCatalogFile());
const draft = (): LibraryDraft => ({ formatVersion: 1, siteKey: 'asce', baseRevision: `local:v1:sha256:${'0'.repeat(64)}`, editVersion: 0, data: structuredClone(catalog.data) });
afterEach(() => vi.unstubAllGlobals());

it('offers only declared Beneficiary and Payment page controls', () => {
  const html = renderToStaticMarkup(<LibraryCompositionEditor draft={draft()} update={() => {}} />);
  expect(html).toContain('Page list and order are global.');
  expect(html).toContain('Beneficiary');
  expect(html).toContain('Payment');
  expect(html).not.toContain('Membership');
  expect(html).not.toContain('Health TELE');
});

it('enforces the same page permissions at the draft mutation boundary and supports optional mode', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const original = createLibraryDraft(await publishedCatalogRepository().open(), 'asce');
  for (const page of ['membership', 'contact', 'health-qd', 'resume']) {
    expect(sitePageRequirementOptions(page)).toEqual([]);
    expect(() => editDraftParticipation(original, 'page', page, false)).toThrow('Page participation is global');
  }
  const authored = (page: string) => freshStartSource().fields.sitePages!.asce[page].requirement;
  for (const page of ['beneficiary', 'payment']) {
    expect(sitePageRequirementOptions(page)).toEqual(['none', 'optional', 'required']);
    for (const requirement of ['none', 'optional', 'required'] as const) {
      const edited = editDraftPageRequirement(original, page, requirement);
      expect(edited.data.sitePages.find(row => row.siteKey === 'asce' && row.pageKey === page)?.requirement).toBe(requirement);
      expect(edited.editVersion).toBe(original.editVersion + 1);
    }
    expect(original.data.sitePages.find(row => row.siteKey === 'asce' && row.pageKey === page)?.requirement).toBe(authored(page));
  }
});
