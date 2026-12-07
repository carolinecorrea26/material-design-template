import { detachedSiteRepository } from "../repositories/staticSiteAdapter";
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { installPrototypeLibrary, resolveCompiledPrototypeLibrary, resolvePrototypeLibrary, getRelatedPrototypeLibrary, getPrototypeLibrary, getPrototypePageCatalog, getPrototypeSiteOptions, prototypeDraftSiteScope, validatePrototypeEnvelope } from './prototypeLibrary';
import { freshStartSource, withFreshStartCatalog } from './freshStartCatalog';
import { compileApplicationSiteIdentities } from './requirementApplicationCatalog.mjs';
import { getPageDefinitions } from '../config/pages';
import { resolveClientPages } from '../config/resolvers/resolveClientPages';
import { storedApplicationPageRows } from '../pages/admin/library/storedLibraryModel';
import type { SharedCatalog } from '../persistence/sharedCatalog';
import { effectiveSiteSnapshotTables } from '../persistence/catalogTables';
import { applicationUnderwriting } from './coverageRuntime';
import { coverageUnlocksPage, libraryFlowContext, resolvePageParticipation, siteFlowContext } from '../config/flowGates';
import { possibleProductHealthPages } from './coverageJourneyUnderwriting';
import type { CoverageJourneyPolicy } from './coverageJourneyPolicy';
import { effectiveAnalyticsTags } from '../analytics/effectiveTags';
import { resolveSiteCoverage } from '../data/resolvers';
import { getOrderedDecisionEntries } from '../utils/coverageDecisions';
import { getMockEmailSamples } from '../utils/mockEmail';
import { journeyAssignment } from '../migration/freshStartJourneyFixtures';
import { buildContent } from '../content';
import { getResolvedFieldResolutionsForSite } from '../config/fields/resolvedFieldRegistry';
import { getSiteFieldInventory } from '../config/fields/inspectionInventory';
import { getAssociationsForSite, getEffectiveSiteConfig, getHostingAssociation, getHostingAssociationForSite, getSite, getSiteAssociations, getSiteCoverages, getTpaForAssociation } from '../repositories/sites';
import { resolveSiteSupportContact } from '../data/siteSupport';
import { resolvePortalDraft } from '../services/portalDrafts';

const { data, analyticsTags } = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')) as SharedCatalog;
afterEach(() => { installPrototypeLibrary(null); sessionStorage.clear(); });

it('resolves canonical cross-Site page participation after compiling only the startup Site', () => {
  const siteScope = ['asce', 'amagi', 'waepa'];
  const retained = {
    ...data,
    sites: data.sites.filter(site => site.key !== 'amagi'),
    sitePages: data.sitePages.map(row => row.siteKey === 'amagi' && row.pageKey === 'payment'
      ? { ...row, requirement: 'required' as const, position: 999 } : row),
  };
  const identities = compileApplicationSiteIdentities(retained, freshStartSource(), undefined, siteScope);
  const full = withFreshStartCatalog(retained, undefined, siteScope);
  const selected = withFreshStartCatalog(identities, 'asce', siteScope);
  const active = resolveCompiledPrototypeLibrary(selected, 'asce', 'startup-scope');
  installPrototypeLibrary(active);

  const expected = resolveCompiledPrototypeLibrary(full, 'amagi', 'startup-scope');
  const related = getRelatedPrototypeLibrary('amagi')!;
  expect(related.pages).toEqual(expected.pages);
  expect(getPrototypePageCatalog('amagi')).toEqual(expected.pages);
  expect(getPageDefinitions('amagi')).toEqual(expected.pages.map(page => page.definition));
  expect(resolveClientPages(related.client, 'amagi').find(page => page.id === 'payment')?.effective.included).toBe(false);
  const catalog = { data: full, revision: 'startup-scope', analyticsTags: [], siteScope };
  expect(storedApplicationPageRows(catalog, 'amagi').map(page => page.key)).not.toContain('payment');
  expect(storedApplicationPageRows(catalog, 'all').map(page => page.key)).toContain('payment');
  expect(getRelatedPrototypeLibrary('waepa-standard')).toBe(getRelatedPrototypeLibrary('waepa'));
  expect(getRelatedPrototypeLibrary('nso')).toBeNull();
  expect(getPrototypePageCatalog('nso')).toBeNull();
  expect(getPrototypePageCatalog('')).toBeNull();
  expect(getPrototypeSiteOptions(active).map(site => site.key).sort()).toEqual([...siteScope].sort());
  expect(getPrototypePageCatalog()?.every(page => page.requirement === undefined)).toBe(true);
  expect(getPrototypeLibrary()).toBe(active);
});

it('reads named Site requirements from the installed revision and keeps its other Sites scoped', () => {
  const staticSite = vi.spyOn(detachedSiteRepository, 'getSite');
  const staticConfiguration = vi.spyOn(detachedSiteRepository, 'getEffectiveSiteConfig');
  const staticHost = vi.spyOn(detachedSiteRepository, 'getHostingAssociation');
  try {
    const active = resolvePrototypeLibrary(data, 'asce', 'catalog-scope', freshStartSource(), ['asce', 'amagi']);
    installPrototypeLibrary(active);
    const related = getRelatedPrototypeLibrary('amagi')!;
    expect(getSite('ama-gi')).toMatchObject({ id: 'amagi', name: 'amagi', hostingAssociationId: 'ama' });
    expect(getHostingAssociationForSite('amagi')?.name).toBe(related.clientIdentity.name);
    expect(getEffectiveSiteConfig('amagi')).toBe(related.client);
    expect(getAssociationsForSite('amagi')).toEqual(related.associationContext.associations);
    expect(getSiteAssociations('amagi').map(row => row.associationId)).toEqual(related.associationContext.links.map(row => row.associationKey));
    expect(getSiteCoverages('amagi').map(row => row.coverageId)).toEqual(related.products.map(product => product.id));
    expect(resolveSiteSupportContact('amagi').name).toBe(related.associationContext.tpa.name);
    expect(buildContent('amagi')).toBe(related.content);
    expect(getResolvedFieldResolutionsForSite('membership', 'ama-gi').map(row => row.field)).toEqual(
      related.site.configuration.pages.find(page => page.key === 'membership')!.fields.map(row => row.definition),
    );

    expect(getSite('waepa')).toBeUndefined();
    expect(getHostingAssociationForSite('waepa')).toBeUndefined();
    expect(getHostingAssociation('waepa')).toBeUndefined();
    expect(getTpaForAssociation('waepa')).toBeUndefined();
    expect(getAssociationsForSite('waepa')).toEqual([]);
    expect(getSiteAssociations('waepa')).toEqual([]);
    expect(getSiteCoverages('waepa')).toEqual([]);
    expect(getResolvedFieldResolutionsForSite('membership', 'waepa')).toEqual([]);
    expect(getSiteFieldInventory('waepa')).toEqual([]);
    expect(() => getEffectiveSiteConfig('waepa')).toThrow('Site is unavailable in the loaded catalog');
    expect(() => buildContent('waepa')).toThrow('Site is unavailable in the loaded catalog');
    expect(staticSite).not.toHaveBeenCalled();
    expect(staticConfiguration).not.toHaveBeenCalled();
    expect(staticHost).not.toHaveBeenCalled();
    expect(getPrototypeLibrary()).toBe(active);

    installPrototypeLibrary(null);
    expect(getSite('waepa')?.id).toBe('waepa');
    expect(staticSite).toHaveBeenCalledWith('waepa');
  } finally {
    staticSite.mockRestore();
    staticConfiguration.mockRestore();
    staticHost.mockRestore();
  }
});

it('keeps named reads within the published Site scope when opening a saved Portal draft', () => {
  const revision = 'draft-site-scope';
  const draft = resolvePortalDraft({ formatVersion: 1, data, analyticsTags, revision, siteScope: ['asce'] }, 'asce',
    { id: 'preview', siteKey: 'asce', baseRevision: revision, version: 1, formTemplate: 'single', updatedAt: '' });
  installPrototypeLibrary(draft);
  expect(getSite('asce')?.templateType).toBe('single');
  expect(getPrototypeSiteOptions(draft).map(site => site.key)).toEqual(['asce']);
  expect(getSite('waepa')).toBeUndefined();
});

it('keeps mock previews within the published scope and admits their selected Builder Site', () => {
  const siteScope = ['asce'];
  const snapshot = Object.fromEntries(effectiveSiteSnapshotTables.map(table => [table, data[table]]));
  const envelope = (siteKey: string) => ({
    mode: 'mock', revision: 'mock-scope',
    payload: { formatVersion: 1, siteKey, baseRevision: `local:v1:sha256:${'0'.repeat(64)}`, editVersion: 0, data: snapshot },
  });
  const library = validatePrototypeEnvelope(envelope('asce'), 'asce', siteScope);
  expect(getPrototypeSiteOptions(library).map(site => site.key)).toEqual(siteScope);
  expect(() => validatePrototypeEnvelope(envelope('waepa'), 'waepa', siteScope)).toThrow('Unavailable Site: waepa');
  const builderSite = { ...data.sites[0], id: 'build-site-synthetic', key: 'synthetic' };
  const saved = { sites: [...data.sites, builderSite] };
  expect(prototypeDraftSiteScope(saved, 'synthetic', siteScope)).toEqual(['asce', 'synthetic']);
  expect(prototypeDraftSiteScope(saved, 'waepa', siteScope)).toBe(siteScope);
});

it('renders mock emails from their supplied Site projection across installed scopes', () => {
  const asce = resolvePrototypeLibrary(data, 'asce', 'active-scope', undefined, ['asce']);
  const waepa = resolvePrototypeLibrary(data, 'waepa', 'mail-preview');
  waepa.content.shared.emailMessages['footer-no-reply'] = 'Captured footer copy';
  waepa.content.shared.emailSenderName = 'Captured sender';
  installPrototypeLibrary(asce);
  expect(getSite('waepa')).toBeUndefined();
  const emails = getMockEmailSamples('waepa', { library: waepa, resumeRecipient: 'Advisor' });
  expect(emails.every(email => email.html.includes('Captured footer copy') && email.fromName === 'Captured sender')).toBe(true);
  expect(getPrototypeLibrary()).toBe(asce);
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
  expect(effectiveAnalyticsTags(analyticsTags, waepa).some(tag => tag.pageId === actual && tag.kind === 'page')).toBe(true);
  expect(getPrototypeSiteOptions(asce).some(site => site.key === 'waepa')).toBe(true);
  expect(getRelatedPrototypeLibrary('waepa')?.products).toEqual(waepa.products);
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
  const trackedPages = effectiveAnalyticsTags(analyticsTags, related).filter(tag => tag.kind === 'page').map(tag => tag.pageId);
  expect(trackedPages).toContain('health-si');
  expect(trackedPages).not.toContain('health-tele');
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
