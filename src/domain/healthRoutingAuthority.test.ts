import { readFileSync } from 'node:fs';
import dayjs from 'dayjs';
import { afterEach, expect, it } from 'vitest';
import { installPrototypeLibrary, resolveCompiledPrototypeLibrary, resolvePrototypeLibrary, getRelatedPrototypeLibrary, getPrototypeLibrary } from './prototypeLibrary';
import { freshStartSource, withFreshStartCatalog } from './freshStartCatalog';
import { compileApplicationSiteIdentities } from './requirementApplicationCatalog.mjs';
import { getPageDefinitions } from '../config/pages';
import { resolveClientPages } from '../config/resolvers/resolveClientPages';
import { getLibraryPages } from '../pages/admin/library/libraryInspection';
import type { SharedCatalog } from '../persistence/sharedCatalog';
import { applicationUnderwriting } from './coverageRuntime';
import { coverageUnlocksPage, libraryFlowContext, resolvePageParticipation, siteFlowContext } from '../config/flowGates';
import { possibleProductHealthPages, resolveJourneyUnderwriting } from './coverageJourneyUnderwriting';
import type { CoverageJourneyPolicy } from './coverageJourneyPolicy';
import { getAnalyticsInventory } from '../analytics/inventory';
import { resolveSiteCoverage } from '../data/resolvers';
import { findSiteIdUnlockingPage } from '../config/client/findClientForPage';
import { getOrderedDecisionEntries } from '../utils/coverageDecisions';
import { getMockEmailSamples } from '../utils/mockEmail';
import { journeyAssignment } from '../migration/freshStartJourneyFixtures';
import { applicablePrototypePages } from './buildReviewPages';
import { configuredHealthQuestionnaire } from './configuredHealthQuestionnaire';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

const data = (readSharedCatalogFile() as SharedCatalog).data;
afterEach(() => { installPrototypeLibrary(null); sessionStorage.clear(); });

it('keeps ABE’s CIR rider and native Life route without exposing a separate questionnaire', () => {
  const library = resolvePrototypeLibrary(data, 'abe', 'cir-routing');
  installPrototypeLibrary(library);
  const product = library.products.find(product => product.id === 'li-term')!;
  const values = { membership: 'yes', 'state-province': 'PA', 'birth-date': dayjs().subtract(40, 'year').format('YYYY-MM-DD'), coverageSelections: [product.id], productApplicants: { [product.id]: ['member'] }, coverageAmounts: { [`${product.id}:member`]: 100000 }, coverageRiders: { [`${product.id}:cir:member`]: true } };
  expect(product.riders?.some(rider => rider.id === 'cir')).toBe(true);
  expect(applicationUnderwriting(product, 'member', values)).toMatchObject({ underwritingType: 'QD', healthPage: 'health-qd' });
  expect(configuredHealthQuestionnaire(library.site, 'health-cir', 'member', values).status).toBe('unassigned');
  expect(resolvePageParticipation('health-cir', values, { coverages: library.products })).toBe(false);
  expect(getLibraryPages('global', 'abe').map(page => page.id)).toContain('health-cir');
  for (const site of ['abe', 'asce', 'avmalifetrust', 'waepa']) {
    const target = getRelatedPrototypeLibrary(site)!;
    expect(applicablePrototypePages(target).map(page => page.key), site).not.toContain('health-cir');
  }
});

it('routes AAFP full-underwriting Disability to shared TELE only with QuickDecision Life', () => {
  const library = resolvePrototypeLibrary(data, 'aafpins', 'mixed-aafp');
  installPrototypeLibrary(library);
  const disability = library.products.find(product => product.id === 'di-ltd')!;
  const life = library.products.find(product => product.id === 'li-term')!;
  const values = { membership: 'yes', 'state-province': 'NY', 'birth-date': dayjs().subtract(50, 'year').format('YYYY-MM-DD'), coverageSelections: [life.id, disability.id], productApplicants: { [life.id]: ['member'], [disability.id]: ['member'] }, coverageAmounts: { [`${life.id}:member`]: 250000, [`${disability.id}:member`]: 3000 } };
  expect(applicationUnderwriting(life, 'member', values)).toMatchObject({ underwritingType: 'QD', healthPage: 'health-qd' });
  expect(applicationUnderwriting(disability, 'member', values)).toMatchObject({ underwritingType: 'FUW', healthPage: 'health-tele' });
  expect(resolvePageParticipation('health-tele', values, { coverages: library.products })).toBe(true);
  expect(resolvePageParticipation('health-di-supp', values, { coverages: library.products })).toBe(false);
  const disabilityOnly = { ...values, coverageSelections: [disability.id] };
  const lifeFullUnderwriting = { ...values, coverageAmounts: { ...values.coverageAmounts, [`${life.id}:member`]: 750000 } };
  for (const nonMixed of [disabilityOnly, lifeFullUnderwriting]) {
    expect(applicationUnderwriting(disability, 'member', nonMixed)).toMatchObject({ underwritingType: 'FUW', healthPage: 'health-di-supp' });
  }
  expect(applicationUnderwriting(disability, 'member', { ...values, 'birth-date': dayjs().subtract(45, 'year').format('YYYY-MM-DD') })).toMatchObject({ underwritingType: 'QD', healthPage: 'health-qd' });
  expect(resolvePageParticipation('payment', { ...values, coverageSelections: [life.id] }, { coverages: library.products })).toBe(true);
  expect(possibleProductHealthPages(library.site, disability.id, ['member'])).toEqual(expect.arrayContaining(['health-tele', 'health-di-supp']));
});

it('only lists member QuickDecision routes for ABE Disability products with member-only QD limits', () => {
  const library = resolvePrototypeLibrary(data, 'abe', 'applicant-qd-routes');
  const product = library.products.find(product => product.categoryId === 'DI' && product.applicants.includes('spouse') &&
    possibleProductHealthPages(library.site, product.id, ['member']).includes('health-qd'))!;
  expect(resolveJourneyUnderwriting(library.site, product.id, 'spouse', 40, 3000)).toMatchObject({ status: 'resolved', pathway: 'FUW' });
  expect(possibleProductHealthPages(library.site, product.id, ['spouse'])).not.toContain('health-qd');
});

it('keeps AVMA Graduate QuickDecision for Level Term in a guaranteed-issue application', () => {
  const library = resolvePrototypeLibrary(data, 'avmalifetrustgrad', 'graduate-mixed');
  installPrototypeLibrary(library);
  const ad = library.products.find(product => product.id === 'li-add')!;
  for (const key of ['li-10yr', 'li-20yr']) {
    const life = library.products.find(product => product.id === key)!;
    const values = { 'state-province': 'NY', 'birth-date': dayjs().subtract(40, 'year').format('YYYY-MM-DD'), coverageSelections: [life.id, ad.id], productApplicants: { [life.id]: ['member'], [ad.id]: ['member'] }, coverageAmounts: { [`${life.id}:member`]: 250000, [`${ad.id}:member`]: 100000 } };
    expect(applicationUnderwriting(ad, 'member', values)).toMatchObject({ underwritingType: 'GI', healthPage: null });
    expect(applicationUnderwriting(life, 'member', values)).toMatchObject({ underwritingType: 'QD', healthPage: 'health-qd' });
    expect(resolvePageParticipation('health-qd', values, { coverages: library.products })).toBe(true);
  }
});

it('resolves canonical cross-Site page participation after compiling only the startup Site', () => {
  const siteScope = ['asce', 'ama-gi', 'waepa'];
  const retained = {
    ...data,
    sites: data.sites.filter(site => site.key !== 'ama-gi'),
    sitePages: data.sitePages.map(row => row.siteKey === 'ama-gi' && row.pageKey === 'payment'
      ? { ...row, requirement: 'required' as const, position: 999 } : row),
  };
  const identities = compileApplicationSiteIdentities(retained, freshStartSource(), undefined, siteScope);
  const full = withFreshStartCatalog(retained, undefined, siteScope);
  const selected = withFreshStartCatalog(identities, 'asce', siteScope);
  const active = resolveCompiledPrototypeLibrary(selected, 'asce', 'startup-scope');
  installPrototypeLibrary(active);

  const expected = resolveCompiledPrototypeLibrary(full, 'ama-gi', 'startup-scope');
  const related = getRelatedPrototypeLibrary('ama-gi')!;
  expect(related.pages).toEqual(expected.pages);
  expect(getPageDefinitions('ama-gi')).toEqual(expected.pages.map(page => page.definition));
  expect(resolveClientPages(related.client, 'ama-gi').find(page => page.id === 'payment')?.effective.included).toBe(false);
  expect(getLibraryPages('effective', 'ama-gi').map(page => page.id)).not.toContain('payment');
  expect(getLibraryPages('global', 'ama-gi').map(page => page.id)).toContain('payment');
  expect(getRelatedPrototypeLibrary('waepa-standard')).toBe(getRelatedPrototypeLibrary('waepa'));
  expect(getRelatedPrototypeLibrary('nso')).toBeNull();
  expect(getPrototypeLibrary()).toBe(active);
});

it('keeps WAEPA Library reachability aligned with actual health routing while another Site is installed', () => {
  const asce = resolvePrototypeLibrary(data, 'asce', 'routing-authority');
  const waepa = resolvePrototypeLibrary(data, 'waepa', 'routing-authority');
  const product = waepa.products.find(product => product.id === 'li-group-term')!;
  const values = { membership: 'current', 'birth-date': '1990-01-01', 'state-province': 'VA', 'active-military': 'no', coverageSelections: [product.id], productApplicants: { [product.id]: ['member'] }, coverageAmounts: { [`${product.id}:member`]: 100000 } };
  installPrototypeLibrary(waepa);
  const actual = applicationUnderwriting(product, 'member', values).healthPage!;
  expect(actual).toBe('health-tele');
  expect(resolvePageParticipation(actual, values)).toBe(true);
  installPrototypeLibrary(asce);
  expect(getOrderedDecisionEntries(values, waepa.products, waepa)[0].underwriting).toMatchObject({ status: 'resolved', healthPage: actual });
  expect(getMockEmailSamples('waepa', { library: waepa }).some(email => email.type === 'receipt')).toBe(true);
  expect(coverageUnlocksPage(actual, product, libraryFlowContext(waepa))).toBe(true);
  expect(coverageUnlocksPage('health-qd', product, libraryFlowContext(waepa))).toBe(false);
  expect(resolveSiteCoverage('waepa').find(row => row.id === product.id)?.healthPagesUnlocked).toContain(actual);
  expect(getAnalyticsInventory('waepa').some(tag => tag.pageId === actual && tag.kind === 'page')).toBe(true);
  const launchSite = findSiteIdUnlockingPage(actual)!;
  expect(getRelatedPrototypeLibrary(launchSite)).not.toBeNull();
  expect(resolveSiteCoverage(launchSite).some(row => row.status !== 'disabled' && row.healthPagesUnlocked.includes(actual))).toBe(true);
  expect(getPrototypeLibrary()).toBe(asce);
});

it('propagates changed Site journey mappings through runtime and cross-Site inspection from the same captured source', () => {
  const source = structuredClone(freshStartSource());
  const row = source.siteProducts.waepa.catalog!.configurationValues.find(row => row.configurationKey === 'template.product-journey-policy.li-group-term')!;
  (row.value as CoverageJourneyPolicy).healthPageByUnderwriting = { QD: 'health-si', FUW: 'health-di-supp' };
  const asce = resolvePrototypeLibrary(data, 'asce', 'changed-routing-authority', source);
  installPrototypeLibrary(asce);
  const related = getRelatedPrototypeLibrary('waepa')!;
  const product = related.products.find(product => product.id === 'li-group-term')!;
  expect(possibleProductHealthPages(related.site, product.id, ['member'])).toEqual(expect.arrayContaining(['health-si', 'health-di-supp']));
  expect(coverageUnlocksPage('health-tele', product, siteFlowContext('waepa'))).toBe(false);
  expect(coverageUnlocksPage('health-si', product, siteFlowContext('waepa'))).toBe(true);
  expect(getAnalyticsInventory('waepa').some(tag => tag.pageId === 'health-si' && tag.kind === 'page')).toBe(true);
  expect(getAnalyticsInventory('waepa').some(tag => tag.pageId === 'health-tele' && tag.kind === 'page')).toBe(false);
  expect(getPrototypeLibrary()).toBe(asce);
  installPrototypeLibrary(related);
  const values = { membership: 'current', 'birth-date': '1990-01-01', 'state-province': 'VA', 'active-military': 'no', coverageSelections: [product.id], productApplicants: { [product.id]: ['member'] }, coverageAmounts: { [`${product.id}:member`]: 100000 } };
  expect(applicationUnderwriting(product, 'member', values).healthPage).toBe('health-si');
});

it('preserves explicit Association Health overrides in runtime and capability inspection', () => {
  const source = structuredClone(freshStartSource());
  const base = resolvePrototypeLibrary(data, 'asce', 'association-health-base');
  const association = base.associationContext.associations[0];
  const policy = journeyAssignment(source, 'asce', 'li-term');
  policy.associationChoices = [{ key: association.id, label: association.name }];
  policy.associationUnderwriting = [{ associationKey: association.id, applicantKey: 'member', bands: [{ minimumAgeYears: 17, maximumAgeYears: 75, minimumAmount: 1, maximumAmount: 1000000, pathway: 'QD', healthPage: 'health-si' }] }];
  const library = resolvePrototypeLibrary(data, 'asce', 'association-health-override', source);
  installPrototypeLibrary(library);
  const product = library.products.find(product => product.id === 'li-term')!;
  const values = { membership: association.id, 'birth-date': '1990-01-01', coverageSelections: [product.id], productApplicants: { [product.id]: ['member'] }, coverageAmounts: { [`${product.id}:member`]: 100000 } };
  expect(applicationUnderwriting(product, 'member', values)).toMatchObject({ status: 'resolved', underwritingType: 'QD', healthPage: 'health-si' });
  expect(possibleProductHealthPages(library.site, product.id, ['member'])).toEqual(['health-si']);
  expect(coverageUnlocksPage('health-si', product, libraryFlowContext(library))).toBe(true);
  expect(coverageUnlocksPage('health-qd', { ...product, applicants: ['member'] }, libraryFlowContext(library))).toBe(false);
});
