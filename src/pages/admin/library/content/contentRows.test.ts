import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { contentRows } from './contentRows';
import { freshStartSource } from '../../../../domain/freshStartCatalog';
import { compileRequirementCatalog } from '../../../../domain/requirementCatalog.mjs';
import { resolveCompiledPrototypeLibrary, resolvePrototypeLibrary } from '../../../../domain/prototypeLibrary';
import { libraryTemplateNames, matchesLibraryProject } from '../../../../domain/libraryProjectState';
import { homeStartupMessages } from '../../../../app/homeStartupMessages';
import { buildGlobalTemplate } from '../../../../dev/storybook/globalTemplate';
import { projectLibraryCatalog, type LibraryCatalog } from '../../../../services/libraryCatalogService';
import { orderedContentLinks } from '../rules/orderedContentLinks';
import { readSharedCatalogFile } from '../../../../test/sharedCatalogFile';
const catalog = readSharedCatalogFile() as LibraryCatalog;

it.each(['all', 'asce'])('shows one content item for shared copy with every binding and documents in the same inventory (%s)', site => {
  const rows = contentRows(catalog, site);
  expect(new Set(rows.map(row => row.key)).size).toBe(rows.length);
  expect(rows.filter(row => row.key === 'people.self')).toHaveLength(1);
  expect(rows.some(row => row.key === 'coverage.applicantLabels.member')).toBe(false);
  expect(rows.find(row => row.key === 'people.self')?.uses).toContain('coverage.applicantLabels.member');
  for (const [key, label] of [['people.self', 'Member'], ['home.coverage-options.applicant-labels.spouse', 'Spouse'], ['home.coverage-options.applicant-labels.child', 'Child(ren)']]) {
    const row = rows.find(item => item.key === key);
    expect(row?.defaultValue).toBe(label);
    expect(row?.usages).toContainEqual(expect.objectContaining({ component: 'CoverageOptionsPanel' }));
  }
  expect(rows.find(row => row.key === 'action.cancel')?.references).toContain('beneficiary.dialog.cancel');
  const brand = resolveCompiledPrototypeLibrary(catalog.data, 'asce', 'content-test').client.branding;
  expect(rows.find(row => row.key === 'home.startup-messages')).toMatchObject({
    value: [
      'Coverage underwritten by New York Life...',
      `Application for ${site === 'all' ? '{{clientAcronym}}' : brand.acronym || brand.name}-sponsored insurance...`,
      'Getting your application ready...',
    ],
    usages: [expect.objectContaining({ location: 'Initial application loading', component: 'LoadingSpinner' })],
  });
  expect(rows.find(row => row.key === 'navigation.menu.resume-description')).toMatchObject({
    area: 'Shared',
    configurable: false,
    usages: [expect.objectContaining({ location: 'Application menu › Continue Saved Application', component: 'AppMenu', channel: 'Site' })],
  });
  expect(rows.some(row => row.key === 'beneficiary.dialog.cancel')).toBe(false);
  expect(rows.some(row => row.uses.some(use => use.startsWith('Document:')))).toBe(true);
  const note = rows.find(row => row.key === 'membership.page-note')!;
  expect(note.defaultValue).toBe('');
  expect(note.configurable).toBe(true);
  if (site === 'asce') { expect(note.value).toContain('Civil Engineering'); expect(note.status).toBe('Site override'); }
  expect(rows.find(row => row.key === 'receipt.email.subject')?.configurable).toBe(true);
  expect(rows.find(row => row.key === 'receipt.email.title')?.configurable).toBe(true);
});

it('keeps one owner for shared controls and resolves every ordered content destination', () => {
  const rows = contentRows(catalog, 'all');
  const selection = rows.find(row => row.key === 'coverage.select.member')!;
  expect(selection.references).toContain('home.quote.selection-label');
  expect(selection.placements.map(row => row.pageKey)).toEqual(expect.arrayContaining(['home', 'coverage']));
  expect(rows.some(row => row.key === 'home.quote.selection-label')).toBe(false);
  expect(rows.find(row => row.key === 'coverage.alert.joint-spouse-benefit')?.placements.map(row => row.pageKey))
    .toEqual(expect.arrayContaining(['coverage', 'review']));
  expect(rows.find(row => row.key === 'validation.page.ineligible')?.placements.map(row => row.pageKey))
    .toEqual(expect.arrayContaining(['eligibility', 'home']));
  const saved = rows.find(row => row.key === 'recovery.progress-saved')!;
  expect(saved.defaultValue).toBe('Progress saved');
  expect(saved.usages.map(usage => usage.templates)).toEqual([['multi', 'express'], ['single']]);
  for (const [view, { links }] of orderedContentLinks) {
    for (const { label, filters } of links) {
      expect(rows.some(row => filters.usedInPage
        ? row.placements.some(placement => placement.pageKey === filters.usedInPage)
        : [...row.references, ...row.uses].some(reference => reference.includes(filters.q))), `${view}/${label}`).toBe(true);
    }
  }
});

it('shows effective wording and its applicability for each enrolled Site across all three layouts', () => {
  const projected = projectLibraryCatalog(catalog);
  expect(projected.data.sites).toHaveLength(13);
  for (const { key } of projected.data.sites) {
    const site = resolveCompiledPrototypeLibrary(catalog.data, key, 'content-layouts');
    const rows = contentRows(projected, key);
    const byKey = new Map(rows.map(row => [row.key, row]));
    expect(byKey.size, key).toBe(rows.length);
    expect(byKey.get('home.startup-messages')?.value, key).toEqual(
      homeStartupMessages(site.client.branding.acronym || site.client.branding.name, site.content.home.startupMessages),
    );
    expect(byKey.get('home.quote-first.description')?.value, key).toBe(
      String(freshStartSource().content['home.quote-first.description']).replace('{{clientAcronym}}', site.client.branding.acronym ?? ''),
    );
    for (const [key, projection] of [
      ['membership.page-note', 'pages.membership.infoNote'],
      ['payment.notes', 'payment.notes'],
      ['receipt.email.subject', 'receipt.email.subject'],
      ['home.landing-notice', 'home.landingNotice'],
    ]) {
      const effective = site.site.configuration.content.find(row => row.key === projection);
      if (effective) expect(byKey.get(key)?.value, `${site.site.siteKey}/${key}`).toEqual(effective.value);
    }
    const payment = byKey.get('payment.notes')!;
    const paymentEnabled = site.site.configuration.pages.some(page => page.key === 'payment' && page.requirement !== 'none');
    expect(payment.placements.find(page => page.pageKey === 'payment')?.disabled ?? false, key).toBe(!paymentEnabled);
    expect(libraryTemplateNames(payment), key).toEqual(['Multi-page', 'Single-page', 'Express after approval']);
    expect(libraryTemplateNames(byKey.get('action.cancel')), key).toEqual(['Multi-page', 'Single-page', 'Express', 'Express after approval']);
    for (const template of ['multi', 'single', 'express'] as const) {
      const has = (id: string, state: 'All' | 'Current' | 'Future' = 'All') => {
        expect(byKey.has(id), `${key}/${id}`).toBe(true);
        return matchesLibraryProject(byKey.get(id), { state, template });
      };
      expect(has('home.quote.apply-for-coverage'), `${key}/${template}/Quote`).toBe(template !== 'single');
      expect(has('home.hero.underwritten-by')).toBe(true);
      expect(has('home.hero.explore')).toBe(template !== 'single');
      expect(byKey.has('home.hero.resume-prompt')).toBe(false);
      expect(byKey.has('home.hero.resume-link')).toBe(false);
      expect(has('home.quote-section.title')).toBe(template !== 'single');
      expect(has('home.quote-first.description')).toBe(template !== 'single');
      expect(has('interface.edit-step'), `${key}/${template}/Edit`).toBe(template === 'single');
      expect(has('recovery.progress-saved')).toBe(true);
      expect(has('payment.notes', 'Current')).toBe(template !== 'express');
      expect(has('payment.notes', 'Future')).toBe(template === 'express');
      expect(has('beneficiary.dialog.save', 'Future')).toBe(template === 'express');
      expect(has('application.ui.loading-approved-coverage')).toBe(template === 'express');
      expect(has('receipt.payment-notice')).toBe(template !== 'express');
      expect(has('receipt.document-download-labels.payment')).toBe(template !== 'express');
      expect(has('receipt.coverage-decisions.description')).toBe(template !== 'express');
      expect(has('receipt.express.coverage-decisions-description')).toBe(template === 'express');
      expect(has('receipt.express.next-steps')).toBe(template === 'express');
    }
  }
}, 60000);
it('keeps Library, prototype and Storybook on the same canonical applicant labels without captured copies', () => {
  const source = structuredClone(freshStartSource());
  source.content['people.self'] = 'Primary applicant';
  const input = structuredClone(catalog.data);
  input.contentEntries = []; input.contentValues = [];
  const data = compileRequirementCatalog(input, source);
  const library = resolvePrototypeLibrary(data, 'asce', 'shared-content', source);
  expect(library.client.applicantLabels?.member).toBe('Primary applicant');
  expect(library.content.coverage.applicantLabels.member).toBe('Primary applicant');
  expect(library.content.shared.applicantSectionTitles.self).toBe('Primary applicant');
  expect(contentRows({ ...catalog, data }, 'asce', source).find(row => row.key === 'people.self')?.value).toBe('Primary applicant');
  // Storybook consumes the same compiled catalog rather than a second copy of labels.
  expect(buildGlobalTemplate(catalog).content.coverage.applicantLabels.member).toBe(freshStartSource().content['people.self']);
});

it('keeps global document definitions visible without a captured Site document assignment', () => {
  const source = structuredClone(freshStartSource());
  source.siteApplication.asce.records.siteDocuments = [];
  const input = structuredClone(catalog);
  input.data.siteDocuments = [];
  expect(contentRows(input, 'asce', source).some(row => row.key === 'product.li-term.brochure')).toBe(true);
  expect(contentRows(input, 'ama', source).find(row => row.key === 'product.li-term.brochure')).toMatchObject({
    status: 'No brochure configured', group: 'Documents', section: 'Product brochures',
  });
});

it('places each advisor handoff label once across the confirmation and email', () => {
  const rows = contentRows(catalog, 'asce');
  for (const [canonical, reference] of [
    ['confirmation.advisor.applicant-name', 'email.advisor.applicant-name'],
    ['confirmation.advisor.applicant-email', 'email.advisor.applicant-email'],
    ['confirmation.advisor.sent', 'email.advisor.sent-for-signature'],
    ['confirmation.advisor.deletion', 'email.advisor.scheduled-for-deletion'],
  ]) {
    const row = rows.find(item => item.key === canonical);
    expect(row).toMatchObject({
      group: 'Pages', sourceFile: 'requirements/global/content/wording/confirmations.json',
      references: expect.arrayContaining([reference]),
      usages: expect.arrayContaining([
        expect.objectContaining({ pageKey: 'advisor-send-confirmation', channel: 'Site' }),
        expect.objectContaining({ channel: 'Email' }),
      ]),
    });
    expect(rows.some(item => item.key === reference)).toBe(false);
  }
});

it('credits a product category wording assignment to the Site even when it matches the default', () => {
  const source = structuredClone(freshStartSource());
  const key = 'coverage.category.oo.description';
  const value = source.content[key] as string;
  source.siteProducts.ama.categories!.OO.description = value;
  const selected = contentRows(catalog, 'ama', source).find(row => row.key === key);
  expect(selected).toMatchObject({
    defaultValue: value, value, status: 'Site override',
    overrideFile: 'requirements/sites/ama/coverage/products.json',
  });
  expect(contentRows(catalog, 'all', source).find(row => row.key === key)).toMatchObject({ status: 'Global default', value });
});

it('shows effective product wording from the same Site assignment as the product cards', () => {
  const key = 'coverage.product.li-add.name';
  expect(contentRows(catalog, 'asce').find(row => row.key === key)).toMatchObject({
    defaultValue: 'High-Limit Death and Dismemberment Insurance', value: 'High-Limit Accident Insurance',
    status: 'Site override', overrideFile: 'requirements/sites/asce/coverage/products.json',
  });
});

it('orders shared wording first, then application pages, and presents readable locations', () => {
  const rows = contentRows(catalog, 'asce');
  expect(rows[0].area).toBe('Shared');
  const first = (area: string) => rows.findIndex(row => row.area === area);
  expect(first('Home')).toBeLessThan(first('Membership'));
  expect(first('Membership')).toBeLessThan(first('Coverage'));
  expect(first('Coverage')).toBeLessThan(first('Review'));
  const title = rows.find(row => row.key === 'membership.title')!;
  expect(title.placements).toContainEqual({ pageKey: 'membership', label: 'Membership' });
  expect(rows.some(row => ['application.document-preview.prepared-on', 'application.document-preview.no', 'application.document-preview.yes'].includes(row.key))).toBe(false);
});

it.each(['all', 'asce'])('includes displayed content with real placements and excludes metadata or captured orphans (%s)', site => {
  const source = structuredClone(freshStartSource());
  source.content['audit.orphan'] = 'Unplaced wording';
  source.contentBindings['audit.orphan'] = 'audit.orphan';
  const input = structuredClone(catalog);
  input.data.contentEntries.push({ ...input.data.contentEntries[0], id: 'audit.captured', key: 'audit.captured', definition: { path: ['audit', 'captured'] } });
  const rows = contentRows(input, site, source);
  expect(rows.some(row => ['audit.orphan', 'audit.captured', 'application.ui.challenge-failed', 'status.health-cir.body'].includes(row.key))).toBe(false);
  for (const group of source.contentInventory.exclusions) for (const key of group.keys) expect(rows.some(row => row.key === key), key).toBe(false);
  expect(rows.every(row => row.usages.length && row.sourceFile)).toBe(true);
  expect(rows.find(row => row.key === 'footer.terms-of-use-content.title')).toMatchObject({
    sourceFile: 'requirements/global/content/wording/application.json',
    usages: [expect.objectContaining({ location: 'Site footer › Terms of Use dialog', component: 'AppFooter', when: 'After opening Terms of Use' })],
  });
  if (site === 'asce') expect(rows.find(row => row.key === 'membership.page-note')?.overrideFile).toBe('requirements/sites/asce/pages/membership.json');
});

it('keeps planned header copy and retired status containers out of active projections', () => {
  const source = freshStartSource();
  const planned = JSON.parse(readFileSync('requirements/global/coverage/plan.json', 'utf8')) as { status: string; content: Record<string, unknown> };
  expect(planned.status).toBe('planned');
  const input = structuredClone(catalog);
  input.data.contentEntries.push({ ...input.data.contentEntries[0], id: 'statusMessages', key: 'statusMessages', definition: { path: ['statusMessages'] } });
  input.data.contentValues.push({ ...input.data.contentValues[0], id: 'retired-status-container', key: 'retired-status-container', contentKey: 'statusMessages', scope: 'global', siteKey: null, hostingAssociationKey: null, value: { healthCir: { body: 'Old placeholder content' } } });
  const data = compileRequirementCatalog(input.data, source);
  expect(data.contentEntries.some(row => row.key === 'statusMessages')).toBe(false);
  expect(data.contentValues.some(row => row.contentKey === 'statusMessages')).toBe(false);
  const rows = contentRows({ ...input, data }, 'all', source);
  for (const key of Object.keys(planned.content)) {
    expect(Object.hasOwn(source.content, key), key).toBe(false);
    expect(Object.hasOwn(source.contentBindings, key), key).toBe(false);
    expect(rows.some(row => row.key === key), key).toBe(false);
  }
});
