// @vitest-environment node
import { expect, it } from 'vitest';
import { compareEffectiveSiteBaselines, effectiveSiteBaseline } from './golden-effective-sites.mjs';

function siteFixture() {
  const applicationPage = key => ({ key, enabled: true, requirement: 'required', definition: { flow: 'application', path: `/${key}` } });
  return {
    revision: 'loaded-catalog-revision',
    clientIdentity: { key: 'example-association', displayId: 12, updatedAt: '2026-12-04', sourceReference: 'captured evidence' },
    associationContext: { selection: { mode: 'fixed' } },
    client: { features: { defaultTemplate: 'multi' } },
    site: {
      hostingAssociationKey: 'example-association',
      products: [],
      configuration: { pages: [{ key: 'membership' }], products: [{ key: 'life', rules: [{ minimumAge: 18, provenance: [{ sourceReference: 'first source' }] }] }] },
    },
    pages: [applicationPage('membership'), applicationPage('coverage'), { key: 'admin', definition: { flow: 'internal' } }],
    fields: [{ id: 'member', label: 'Membership' }],
    products: [{ id: 'life', applicants: ['member'], riders: [{ id: 'example-rider' }] }],
    content: { pages: { admin: { title: 'Internal example' } }, privacy: { title: 'Privacy Notice', revision: '2026-12-04' } },
    settings: { features: { defaultTemplate: 'multi' } },
  };
}

it('ignores source metadata, catalog revision and internal route changes', () => {
  const library = siteFixture();
  const baseline = effectiveSiteBaseline(library);
  library.revision = 'new-catalog-revision';
  library.clientIdentity.displayId = 34;
  library.clientIdentity.updatedAt = '2026-12-05';
  library.clientIdentity.sourceReference = 'updated evidence citation';
  library.site.configuration.products[0].rules[0].provenance[0].sourceReference = 'second source';
  library.pages[2].definition.path = '/internal/example';
  library.content.pages.admin.title = 'Updated internal example';
  expect(effectiveSiteBaseline(library)).toEqual(baseline);
});

it('reports differences in application order, coverage policy and authored document revisions', () => {
  const library = siteFixture();
  const before = effectiveSiteBaseline(library);
  library.pages.reverse();
  library.site.configuration.products[0].rules[0].minimumAge = 19;
  library.content.privacy.revision = '2026-12-05';
  const after = effectiveSiteBaseline(library);
  expect(after.applicationPages.map(page => page.key)).toEqual(['coverage', 'membership']);
  expect(compareEffectiveSiteBaselines({ example: before }, { example: after })).toEqual([
    { site: 'example', status: 'changed', changedSections: ['application', 'content', 'coverage'] },
  ]);
});

it('flags enrollment additions and removals independently from changed projections', () => {
  const site = effectiveSiteBaseline(siteFixture());
  expect(compareEffectiveSiteBaselines({ 'former-site': site, retained: site }, { 'new-site': site, retained: site })).toEqual([
    { site: 'former-site', status: 'no longer enrolled', changedSections: [] },
    { site: 'new-site', status: 'missing baseline', changedSections: [] },
    { site: 'retained', status: 'match', changedSections: [] },
  ]);
});
