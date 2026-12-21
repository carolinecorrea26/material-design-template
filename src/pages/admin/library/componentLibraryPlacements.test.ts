import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { projectLibraryCatalog, type LibraryCatalog } from '../../../services/libraryCatalogService';
import { resolveCompiledPrototypeLibrary } from '../../../domain/prototypeLibrary';
import { matchesLibraryProject } from '../../../domain/libraryProjectState';
import { componentPagePlacements, componentPlacementContext, componentsForPage } from './componentLibraryPlacements';
import { readSharedCatalogFile } from '../../../test/sharedCatalogFile';

it('projects canonical component placements across every enrolled Site and layout', () => {
  const catalog = projectLibraryCatalog(readSharedCatalogFile() as LibraryCatalog);
  const { data } = catalog;
  const component = (name: string) => data.components.find(row => row.definition.name === name)!;
  const layouts = ['multi', 'single', 'express'] as const;
  expect(data.sites).toHaveLength(13);
  expect(new Set(data.components.map(row => row.key)).size).toBe(data.components.length);
  for (const site of data.sites) {
    const library = resolveCompiledPrototypeLibrary(data, site.key, catalog.revision);
    const context = componentPlacementContext(catalog, library);
    const payment = context.pages.find(page => page.key === 'payment')!;
    const placement = componentPagePlacements(component('PaymentSections'), context).find(row => row.page.key === payment.key)!;
    expect(!!placement.reason, site.key).toBe(!payment.enabled);
    const membership = context.pages.find(page => page.key === 'membership')!;
    for (const layout of layouts) {
      const ids = new Set(componentsForPage(data.components, membership, context, layout).map(row => row.definition.name));
      expect(ids.has('SinglePageSections'), `${site.key}/${layout}`).toBe(layout === 'single');
      expect(ids.has('ProgressStep'), `${site.key}/${layout}`).toBe(layout !== 'single');
      expect(matchesLibraryProject(placement, { state: 'Current', template: layout })).toBe(layout !== 'express');
      expect(matchesLibraryProject(placement, { state: 'Future', template: layout })).toBe(layout === 'express');
    }
    const setup = componentsForPage(data.components, payment, context, 'express').map(row => row.definition.name);
    expect(setup).toContain('PaymentSections');
    expect(setup).not.toContain('AppShell');
    expect(setup).not.toContain('AppMenu');
  }
}, 60000);
