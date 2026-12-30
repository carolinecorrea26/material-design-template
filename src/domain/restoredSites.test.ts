import { templateSourceLibraries } from '../dev/storybook/globalTemplate';
import configurationBindings from '../../requirements/global/configurations/bindings.json';
import { afterEach, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { freshStartSource } from './freshStartCatalog';
import { compileApplicationSiteIdentities } from './requirementApplicationCatalog.mjs';
import { installPrototypeLibrary, resolvePrototypeLibrary } from './prototypeLibrary';
import { projectLibraryCatalog, type LibraryCatalog } from '../services/libraryCatalogService';
import { portalLibraryData } from './portalLibraryScope';
import { getClientPageFields } from '../config/clientFields/getClientPageFields';
import { getActiveClientCoverages } from '../config/client/getActiveClientCoverages';
import { getCoverageAmountChoices } from '../utils/coverageAmounts';
import { prototypeCoverageDecision } from './prototypeCoverageDecision';
import { prototypeApplicantOperand } from './prototypeApplicantOperands';
import { resolveCoverageQuestionSections } from '../config/resolvers/resolveCoverageQuestionSections';
import { getQuoteQuestionFieldIds } from '../config/fields/homeQuoteFields';
import { applicationRiderOptions, reconcileApplicationRiders } from './applicationRiders';
import { getRiderOnlyOptions } from './coverageRiderOnly';
import { financialQuestionnaireForApplication } from './financialQuestionnaire';
import { buildSelectedCoverageEntries } from '../utils/coverageDecisions';
import { beneficiaryQuestionsEnabled } from './beneficiaryParticipation';
import { resolveCoverageJourneyPolicy } from './coverageJourneyPolicy';
import { resolveEffectiveEligibility } from './effectiveSite';
import { resolveJourneyUnderwriting } from './coverageJourneyUnderwriting';
import { resolveQuestionParticipation, resolveScheduledChildren } from './coverageJourney';
import { coverageProductRows } from '../pages/admin/library/coverage/coverageProductRows';
import { getFieldValidationRules } from '../utils/fieldValidation';
import { evaluateConditionClause } from './conditionValidation';
import { resolveLifeAggregateParticipation } from './lifeAggregatePolicy';
import { applicationProductEligibility, resolveApplicationCoverage, validateApplicationCoverages } from './coverageRuntime';
import { requirementCoverageRows } from './requirementCoverage';
import { resolveFlowGate } from '../config/flowGates';
import { prototypeRateDisplay } from '../app/usePrototypeRates';
import { resolveRatePresentation } from './ratePresentation';
import { resolveNormalizedResidency } from './residencyPolicy';
import { resolveReviewExperience } from '../config/reviewExperience';
import { contentRows } from '../pages/admin/library/content/contentRows';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

const catalog = readSharedCatalogFile() as LibraryCatalog;
let projected: LibraryCatalog | undefined;
const publishedLibrary = () => projected ??= projectLibraryCatalog(catalog);
const expected = {
  ama: ['li-term', 'li-10yr', 'li-15yr', 'li-20yr', 'li-preferred', 'li-premier-accident', 'di-step-rated', 'di-level-rated', 'oo-office-overhead', 'sh-hospital-income'],
  waepa: ['li-group-term', 'di-short-term'],
  'waepa-gi': ['li-group-term'],
  'ama-gi': ['li-term', 'di-short-term'],
};
afterEach(() => installPrototypeLibrary(null));

it('projects AAFP Insurance and its MCR coverage through the Library, Storybook and prototype', () => {
  const siteKey = 'aafpins';
  const prototype = resolvePrototypeLibrary(catalog.data, siteKey, 'aafpins-enrollment');
  const story = templateSourceLibraries({ ...catalog, siteScope: [siteKey] })[0];
  const library = projectLibraryCatalog(catalog, [siteKey]);
  const products = prototype.products;
  expect(prototype.client.branding).toMatchObject({
    name: 'American Academy of Family Physicians', acronym: 'AAFP', logo: '/client/aafpins/logo.png',
  });
  expect(prototype.clientIdentity.acronym).toBe('AAFP');
  expect(story.client.branding.acronym).toBe('AAFP');
  expect(library.data.sites).toEqual([expect.objectContaining({ key: siteKey, hostingAssociationId: 'mcr.client.aafp' })]);
  expect(library.data.associationEntities.find(association => association.id === 'mcr.client.aafp')?.acronym).toBe('AAFP');
  expect(prototype.client.features?.defaultTemplate).toBe('multi');
  expect(story.products).toEqual(products);
  expect(products.map(({ id, name, applicants }) => [id, name, applicants]).sort()).toEqual([
    ['di-ltd', 'Disability Income Insurance', ['member']],
    ['li-10yr', '10-Year Level Term Life Insurance', ['member', 'spouse', 'child']],
    ['li-20yr', '20-Year Level Term Life Insurance', ['member', 'spouse', 'child']],
    ['li-term', 'Traditional Term Life Insurance', ['member', 'spouse', 'child']],
    ['oo-office-overhead', 'Practice Overhead', ['member']],
  ]);
  expect(coverageProductRows(library.data, siteKey).map(row => [row.id, row.brochureUrl]).sort())
    .toEqual(products.map(product => [product.id, product.brochureUrl]).sort());
  expect(prototype.site.configuration.features.find(feature => feature.key === 'feature-instant-quote')?.enabled).toBe(true);
  for (const product of products) {
    expect(resolveRatePresentation(prototype.site, product.id)).toMatchObject({
      praseConfigured: true, quoteToolEnabled: true, coverageQuoteEnabled: true,
    });
    const request = { productKey: product.id, applicant: 'member' as const, amount: product.categoryId === 'LI' ? 100000 : 1000 };
    for (const surface of ['quote-tool', 'coverage'] as const) {
      const display = prototypeRateDisplay(prototype, request, {}, 'monthly', surface);
      expect(display.status).toBe('available');
      expect(display.status === 'available' ? display.amount : 0).toBeGreaterThan(0);
    }
  }

  installPrototypeLibrary(prototype);
  window.history.replaceState(null, '', '/membership?site=aafpins');
  const membership = getClientPageFields('membership', { membership: 'yes', dependents: ['spouse'] });
  expect(membership.find(field => field.id === 'membership')?.label).toBe('Are you a member of the American Academy of Family Physicians?');
  expect(membership.find(field => field.id === 'member-id')?.required).toBe(true);
  expect(prototype.site.configuration.pages.flatMap(page => page.fields).find(field => field.key === 'spouse-membership' && field.included)?.definition.label)
    .toBe('Is your spouse also a member of the American Academy of Family Physicians?');
  expect(prototype.fieldCollections.children.mapping.fields.find(field => field.id === 'child-unmarried')?.required).toBe(true);

  for (const product of products.filter(product => product.categoryId === 'LI')) {
    const births = [{ key: 'first', birthDate: '2026-05-01' }, { key: 'second', birthDate: '2026-05-02' }];
    expect(resolveScheduledChildren(prototype.site, product.id, births, '2026-11-01', { member: 100000, spouse: 0 }).children.map(child => child.amount))
      .toEqual([10000, 1000]);
    expect(resolveEffectiveEligibility(prototype.site, product.id, 'child', { ageYears: 7, ageDays: 2600, unmarried: false }).eligible).toBe(false);
  }
  const base = { membership: 'yes', 'birth-date': '1990-01-15', 'state-province': 'NY', 'hours-worked-per-week': '40' };
  const standard = { ...base, 'disability-membership-class': 'non-uniformed', 'average-monthly-income': '10000' };
  const resident = { ...base, 'disability-membership-class': 'resident' };
  const uniformed = { ...base, 'disability-membership-class': 'uniformed-grade-o4-morb', 'disability-hazardous-duty-pay': 'yes' };
  const disability = products.find(product => product.id === 'di-ltd')!;
  expect(resolveApplicationCoverage(disability, 'member', standard, products).amounts.at(-1)).toBe(6000);
  expect(resolveApplicationCoverage(disability, 'member', resident, products).amounts.at(-1)).toBe(3500);
  expect(resolveApplicationCoverage(disability, 'member', { ...resident, 'average-monthly-income': '10000', 'other-monthly-disability-benefits': '500' }, products).amounts.at(-1)).toBe(6000);
  expect(resolveApplicationCoverage(disability, 'member', { ...uniformed, coverageWaitingPeriods: { 'di-ltd:member': '90-days' } }, products)).toMatchObject({ amounts: [2500], waitingPeriod: { options: [] } });
  const workFields = getClientPageFields('coverage', uniformed).map(field => field.id);
  expect(workFields).toContain('disability-hazardous-duty-details');
  expect(getClientPageFields('coverage', standard).some(field => field.id === 'disability-hazardous-duty-details')).toBe(false);
  const disabilityEntry = { coverageSelections: ['di-ltd'], productApplicants: { 'di-ltd': ['member'] }, coverageAmounts: { 'di-ltd:member': 1500 } };
  expect(getClientPageFields('profile', { ...standard, ...disabilityEntry }).some(field => field.id === 'has-disability-insurance')).toBe(true);
  expect(getClientPageFields('profile', { ...uniformed, ...disabilityEntry }).some(field => field.id === 'has-disability-insurance')).toBe(false);
  const term = products.find(product => product.id === 'li-term')!;
  const child = (months: number, unmarried = true) => ({
    'child-birth-date': dayjs().subtract(months, 'month').format('YYYY-MM-DD'),
    'child-unmarried': unmarried,
  });
  const childElection = { ...base, dependents: ['child'], coverageSelections: ['li-term'], productApplicants: { 'li-term': ['member'] }, coverageAmounts: { 'li-term:member': 100000 } };
  expect(resolveApplicationCoverage(term, 'child', { ...childElection, children: [child(4), child(8), child(300)] }, products))
    .toMatchObject({ eligibility: 'eligible', amounts: [10000], selectable: true });
  expect(resolveApplicationCoverage(term, 'child', { ...childElection, children: [child(8, false), child(4)] }, products))
    .toMatchObject({ eligibility: 'eligible', amounts: [1000], selectable: true });
  const youngerOnly = { ...term, requirements: { eligibility: [{ applicantType: 'child' as const, maximumAgeYears: 11 }] } };
  const olderOnly = { ...term, requirements: { eligibility: [{ applicantType: 'child' as const, minimumAgeYears: 12 }] } };
  const siblings = { ...childElection, children: [child(72), child(180)] };
  expect(applicationProductEligibility(youngerOnly, 'child', siblings)).toBe('eligible');
  expect(applicationProductEligibility(olderOnly, 'child', siblings)).toBe('eligible');
  expect(applicationProductEligibility(olderOnly, 'child', { ...siblings, children: [child(72)] })).toBe('ineligible');
  const add = term.riders?.find(rider => rider.id === 'add');
  if (!add) throw new Error('Missing accidental death and dismemberment rider');
  expect(applicationRiderOptions(term, add, 'member', { ...base, coverageSelections: ['li-term'], productApplicants: { 'li-term': ['member'] }, coverageAmounts: { 'li-term:member': 200000 } }).choices.at(-1)).toBe(200000);
  const overhead = products.find(product => product.id === 'oo-office-overhead')!;
  expect(resolveApplicationCoverage(overhead, 'member', { ...base, 'monthly-business-expenses': '10000', 'business-expense-responsibility': '50' }, products).amounts.at(-1)).toBe(5000);
  window.history.replaceState(null, '', '/');
}, 60000);

it('projects the ASCE GI fixed offer through the Library, Storybook and single-page prototype', () => {
  const siteKey = 'asce-gi';
  const prototype = resolvePrototypeLibrary(catalog.data, siteKey, 'asce-gi-enrollment');
  const story = templateSourceLibraries({ ...catalog, siteScope: [siteKey] })[0];
  const library = projectLibraryCatalog(catalog, [siteKey]);
  const [product] = prototype.products;
  const faq = 'https://asceinsurance.com/Downloads/ASCE/251997-ASCE-GI-OFFER-FAQ.pdf';

  expect(prototype.site.hostingAssociationKey).toBe('asce');
  expect(prototype.site.enabledAssociationKeys).toEqual(['american-society-of-civil-engineers']);
  expect(prototype.client.features).toMatchObject({ defaultTemplate: 'single', homePageVariant: 'hero-image' });
  expect(prototype.content.home.hero.image.src).toBe('/images/heroes/asce-gi.png');
  expect(prototype.client.coverages.additionalCoverageWarning).toBe('hidden');
  expect(prototype.products).toHaveLength(1);
  expect(product).toMatchObject({
    id: 'li-term', name: 'Traditional Term Life Insurance', brochureUrl: faq,
    applicants: ['member'], underwritingType: 'GI', riders: [],
    gNumber: { primary: 'G-10500-1' }, planCode: { primary: '101' },
  });
  expect(story.products).toEqual(prototype.products);
  expect(coverageProductRows(library.data, siteKey).map(row => [row.id, row.brochureUrl])).toEqual([['li-term', faq]]);
  expect(resolveRatePresentation(prototype.site, product.id).hideCalculatedRates).toBe(true);
  expect(prototype.client.pages?.requirements).toMatchObject({ beneficiary: 'optional', payment: 'none' });

  const membership = prototype.site.configuration.pages.find(page => page.key === 'membership')!;
  expect(membership.fields.find(field => field.key === 'member-id')).toMatchObject({ included: true, definition: { required: false } });
  const profile = prototype.site.configuration.pages.find(page => page.key === 'profile')!;
  expect(profile.fields.find(field => field.key === 'social-security-number')).toMatchObject({
    included: true, definition: { required: true, format: 'ssn' },
  });
  const sections = prototype.site.configuration.pages.find(page => page.key === 'coverage')!.sections.map(section => section.definition.value);
  const questionFields = resolveCoverageQuestionSections({ sections, selectedCategories: ['LI'] }, prototype).flatMap(section => section.fieldIds);
  expect(questionFields).toEqual([]);
  const facts = { membership: 'yes', 'birth-date': '1990-01-15', 'state-province': 'NY' };
  installPrototypeLibrary(prototype);
  expect(resolveApplicationCoverage(product, 'member', facts, prototype.products).amounts).toEqual([100000]);
  const review = resolveReviewExperience(prototype.client, siteKey, prototype.products, {
    ...facts, coverageSelections: ['li-term'], productApplicants: { 'li-term': ['member'] },
    coverageAmounts: { 'li-term:member': 100000 },
  });
  expect(review).toMatchObject({
    authorizationVisible: false,
    premiumContributionStatement: expect.stringContaining('Limited Time Offer'),
  });

  for (const age of [17, 49]) {
    expect(resolveEffectiveEligibility(prototype.site, product.id, 'member', age).eligible).toBe(true);
    expect(resolveJourneyUnderwriting(prototype.site, product.id, 'member', age, 100000)).toMatchObject({
      pathway: 'GI', healthPage: null,
    });
  }
  for (const age of [16, 50]) expect(resolveEffectiveEligibility(prototype.site, product.id, 'member', age).eligible).toBe(false);
  expect(resolveJourneyUnderwriting(prototype.site, product.id, 'member', 35, 50000).status).toBe('unresolved');

  for (const jurisdiction of ['CA-ON', 'US-PR']) {
    expect(resolveNormalizedResidency(prototype.site, product.id, 'member', { jurisdiction }).allowed).toBe(true);
  }
  for (const jurisdiction of ['CA-QC', 'US-GU', 'US-VI', 'US-AA', 'US-AP']) {
    expect(resolveNormalizedResidency(prototype.site, product.id, 'member', { jurisdiction }).allowed).toBe(false);
  }
}, 60000);

it('routes AVMA campaigns to their correct products and enforces the package monthly benefit floor', () => {
  const site = 'avmalifetrust';
  const staleOffering = structuredClone(catalog.data);
  staleOffering.siteProducts.find(row => row.siteId === site && row.productKey === 'li-term')!.enabled = true;
  const library = resolvePrototypeLibrary(staleOffering, site, 'avma-package');
  installPrototypeLibrary(library);
  window.history.replaceState(null, '', '/coverage?site=avmalifetrust&category=li&prods=G-14884-0');
  expect(getActiveClientCoverages().map(product => [product.id, product.name])).toEqual([['li-group-term', 'Family Group Life Insurance']]);
  window.history.replaceState(null, '', '/coverage?site=avmalifetrust&category=di&prods=G-14884-8');
  expect(getActiveClientCoverages().map(product => product.id)).toEqual(['di-basic-protection']);
  window.history.replaceState(null, '', '/coverage?site=avmalifetrust&category=di');
  const packageProduct = library.products.find(product => product.id === 'di-basic-protection')!;
  const base = { membership: 'yes', 'birth-date': '1990-01-15', 'state-province': 'NY', 'hours-worked-per-week': '40' };
  const chosen = { ...base, coverageSelections: [packageProduct.id], productApplicants: { [packageProduct.id]: ['member'] } };
  expect(packageProduct).toMatchObject({ categoryId: 'DI', benefitAmountElection: false, underwritingType: 'NA' });
  for (const [hours, expected] of [['19', 'ineligible'], ['20', 'eligible'], ['', 'needs-information']]) {
    expect(applicationProductEligibility(packageProduct, 'member', { ...base, 'hours-worked-per-week': hours })).toBe(expected);
  }
  expect(requirementCoverageRows(publishedLibrary().data, site)).toContainEqual(expect.objectContaining({
    productKey: packageProduct.id, status: 'verified', sourceReferences: ['Main!C197:D197', 'Main!R197'],
  }));
  expect(library.products.find(product => product.id === 'sh-hospital-income')?.applicantNotes?.child).toContain('only one parent');
  expect(coverageProductRows(publishedLibrary().data, site).find(row => row.id === 'sh-hospital-income')?.notes).toContain('only one parent');
  expect(resolveApplicationCoverage(packageProduct, 'member', base, library.products).prerequisiteError).toContain('$1,000');
  expect(validateApplicationCoverages(library.products, { ...chosen, 'existing-disability-monthly-benefit': '999' })).toContain('$1,000');
  const insured = { ...chosen, 'existing-disability-monthly-benefit': '$1,000' };
  expect(validateApplicationCoverages(library.products, insured)).toBeUndefined();
  expect(resolveFlowGate('beneficiary', insured, library.products)).toBe(true);
  const requested = { ...chosen, coverageSelections: ['di-ltd', packageProduct.id], productApplicants: { ...chosen.productApplicants, 'di-ltd': ['member'] } };
  for (const amount of [999, 1000]) {
    const outcome = resolveApplicationCoverage(packageProduct, 'member', { ...requested, coverageAmounts: { 'di-ltd:member': amount } }, library.products);
    expect(outcome.selectable).toBe(amount === 1000);
    expect(outcome.amounts).toEqual([]);
  }
  const spouseCoverage = { ...requested, dependents: ['spouse'], productApplicants: { ...requested.productApplicants, 'di-ltd': ['spouse'] }, coverageAmounts: { 'di-ltd:spouse': 1000 } };
  expect(resolveApplicationCoverage(packageProduct, 'member', spouseCoverage, library.products).prerequisiteError).toContain('$1,000');
  expect(coverageProductRows(publishedLibrary().data, site).find(row => row.id === packageProduct.id)).toMatchObject({ categoryKey: 'DI', eligibility: expect.stringContaining('$1,000'), amountControl: 'Select package' });
  expect(templateSourceLibraries(catalog).find(example => example.site.siteKey === site)?.products.find(product => product.id === packageProduct.id)).toEqual(packageProduct);
  window.history.replaceState(null, '', '/');
  window.sessionStorage.clear();
}, 60000);

it('projects the NSO fee note and confirmed CSEA Disability residency through the current catalog', () => {
  const nso = resolvePrototypeLibrary(catalog.data, 'nso', 'fee-note');
  const notes = [{ id: 'direct-bill-fee', text: 'Direct Bill fee: $5.00.', productKeys: ['li-term'] }];
  expect(nso.site.configuration.content.find(row => row.key === 'payment.notes')?.value).toEqual(notes);
  expect(contentRows(publishedLibrary(), 'nso').find(row => row.key === 'payment.notes')).toMatchObject({ value: notes, status: 'Site override' });
  expect(templateSourceLibraries(catalog).find(library => library.site.siteKey === 'nso')?.site.configuration.content.find(row => row.key === 'payment.notes')?.value).toEqual(notes);
  const csea = resolvePrototypeLibrary(catalog.data, 'csea', 'residency');
  for (const jurisdiction of ['US-NY', 'US-NJ', 'US-VT', 'US-PA', 'US-CT']) {
    expect(resolveNormalizedResidency(csea.site, 'di-ltd', 'member', { jurisdiction })).toMatchObject({ allowed: true, provisional: false });
  }
  expect(resolveNormalizedResidency(csea.site, 'di-ltd', 'member', { jurisdiction: 'US-MA' }).allowed).toBe(false);
}, 60000);

it('enrolls the Graduate Site as a distinct AVMA multipage Site using the shared projection', () => {
  const siteKey = 'avmalifetrustgrad';
  const main = resolvePrototypeLibrary(catalog.data, 'avma', 'avma-legacy-bookmark');
  const prototype = resolvePrototypeLibrary(catalog.data, siteKey, 'graduate-site');
  const story = templateSourceLibraries({ ...catalog, siteScope: [siteKey] })[0];
  const library = projectLibraryCatalog(catalog, [siteKey]);
  const rows = coverageProductRows(library.data, siteKey);

  expect(main.site.siteKey).toBe('avmalifetrust');
  expect(prototype.site.hostingAssociationKey).toBe(main.site.hostingAssociationKey);
  expect(prototype.associationContext.tpa).toEqual(main.associationContext.tpa);
  expect(prototype.client.branding.logo).toBe(main.client.branding.logo);
  expect(prototype.client.support).toEqual(main.client.support);
  expect(prototype.client.features?.defaultTemplate).toBe('multi');
  expect(prototype.content.home.hero.title).toBe('Graduate Guaranteed Acceptance Program');
  expect(story.products).toEqual(prototype.products);
  expect(rows.map(row => [row.id, row.name]).sort()).toEqual(prototype.products.map(product => [product.id, product.name]).sort());
  expect(rows).toHaveLength(11);
  expect(rows.every(row => !!row.brochureUrl)).toBe(true);
  expect(rows.find(row => row.id === 'di-basic-protection')).toMatchObject({
    categoryKey: 'DI', amountControl: 'Select package', gNumbers: expect.objectContaining({ inline: expect.stringContaining('G-14884-8') }),
  });
  expect(rows.find(row => row.id === 'di-ltd')?.gNumbers.inline).toContain('G-14884-00');
  expect(rows.find(row => row.id === 'li-group-term')?.aggregateDetails).toContain('$2,000,000');

  installPrototypeLibrary(prototype);
  window.history.replaceState(null, '', `/membership?site=${siteKey}`);
  const fields = getClientPageFields('membership', { membership: 'yes' });
  expect(fields.find(field => field.id === 'membership')?.label).toContain('or Student AVMA (SAVMA)');
  expect(fields.find(field => field.id === 'avma-vet-college')?.label).toBe('Veterinary School');
  expect(fields.find(field => field.id === 'avma-graduation-year')).toMatchObject({ format: 'digits', minLength: 4, maxLength: 4 });
  expect(getClientPageFields('membership', { membership: 'no' }).some(field => field.id === 'avma-vet-college')).toBe(false);
  expect(fields.some(field => field.id === 'avma-occupation')).toBe(false);
  const familyLife = resolveCoverageJourneyPolicy(prototype.site, 'li-group-term')!;
  const memberAttestation = familyLife.questions.find(question => question.applicantKey === 'member')!.attestationKey;
  expect(resolveJourneyUnderwriting(prototype.site, 'li-group-term', 'member', 30, 100000)).toMatchObject({ pathway: 'GI', healthPage: null });
  expect(resolveQuestionParticipation(prototype.site, 'li-group-term', 'member', 'new', {}, [memberAttestation], [], 'GI')).toMatchObject({ status: 'resolved', activeFields: [], healthPage: null });
  expect(resolveJourneyUnderwriting(prototype.site, 'li-group-term', 'member', 30, 110000)).toMatchObject({ pathway: 'FUW', healthPage: 'health-tele' });
}, 60000);

it('inherits AMA child participation consistently in Eligibility and the assigned Coverage products', () => {
  const childProducts = ['li-10yr', 'li-15yr', 'li-20yr', 'li-preferred', 'li-premier-accident', 'sh-hospital-income'];
  window.history.replaceState(null, '', '/eligibility?site=ama');
  for (const data of [catalog.data, publishedLibrary().data]) {
    const library = resolvePrototypeLibrary(data, 'ama', 'ama-child-participation');
    installPrototypeLibrary(library);
    expect(library.client.applicantExperience?.coveredPeople).toEqual(['self', 'spouse', 'child']);
    expect(getClientPageFields('eligibility', { membership: 'physician' }).find(field => field.id === 'dependents')?.options?.map(option => option.value)).toEqual(['spouse', 'child']);
    const products = getActiveClientCoverages().filter(product => product.applicants.includes('child'));
    expect(products.map(product => product.id).sort()).toEqual(childProducts);
    for (const product of products) expect(getCoverageAmountChoices(product, 'child').some(amount => amount > 0)).toBe(true);
    expect(library.fieldCollections.children.mapping.fields.length).toBeGreaterThan(0);
  }
});

it('uses WAEPA rider base thresholds and disables standalone CIR across Library and prototype', () => {
  for (const data of [catalog.data, publishedLibrary().data]) {
    const library = resolvePrototypeLibrary(data, 'waepa', 'waepa-rider-policy');
    installPrototypeLibrary(library);
    const product = library.products.find(product => product.id === 'li-group-term')!;
    for (const applicant of ['member', 'spouse'] as const) {
      expect(getRiderOnlyOptions(product, applicant)).toEqual([]);
      for (const [amount, cir, abi] of [[25000, false, false], [50000, true, false], [75000, true, false], [100000, true, true]] as const) {
        const values = { 'birth-date': '1990-01-01', 'spouse-birth-date': '1990-01-01', 'state-province': 'VA', coverageAmounts: { [`${product.id}:${applicant}`]: amount } };
        for (const purpose of [undefined, 'quote'] as const) {
          const facts = purpose === 'quote' ? { coverageAmounts: values.coverageAmounts } : values;
          expect(applicationRiderOptions(product, product.riders!.find(rider => rider.id === 'cir')!, applicant, facts, { purpose }).available).toBe(cir);
          expect(applicationRiderOptions(product, product.riders!.find(rider => rider.id === 'abi')!, applicant, facts, { purpose }).available).toBe(abi);
        }
      }
    }
    const values = { coverageAmounts: { 'li-group-term:member': 50000 }, coverageRiders: { 'li-group-term:cir:member': true, 'li-group-term:abi:member': true } };
    expect(reconcileApplicationRiders([product], values, { purpose: 'quote' }).coverageRiders).toEqual({ 'li-group-term:cir:member': true });
    expect(reconcileApplicationRiders([product], { ...values, coverageAmounts: { 'li-group-term:member': 25000 } }, { purpose: 'quote' }).coverageRiders).toEqual({});
  }
});

it('assigns optional WAEPA beneficiaries and the exclusive $5,000 member DI financial threshold', () => {
  for (const data of [catalog.data, publishedLibrary().data]) {
    const library = resolvePrototypeLibrary(data, 'waepa', 'waepa-page-policies');
    const requirement = library.site.configuration.pages.find(page => page.key === 'beneficiary')!.requirement;
    expect(requirement).toBe('optional');
    expect(beneficiaryQuestionsEnabled(requirement, {})).toBe(false);
    expect(beneficiaryQuestionsEnabled(requirement, { 'beneficiary-information-opt-in': 'yes' })).toBe(true);
    const check = (amount: number, selected = true) => {
      const values = { coverageSelections: selected ? ['di-short-term'] : [], productApplicants: { 'di-short-term': selected ? ['member'] : [] }, coverageAmounts: { 'di-short-term:member': amount } };
      return financialQuestionnaireForApplication(library.site.configuration, buildSelectedCoverageEntries(values, library.products), values);
    };
    expect(check(4999)).toBe(false);
    expect(check(5000)).toBe(false);
    expect(check(5001)).toBe(true);
    expect(check(6000, false)).toBe(false);
  }
  for (const site of ['asce', 'ama', 'waepa-gi']) expect(resolvePrototypeLibrary(catalog.data, site, 'unchanged-financial-policy').site.configuration.financialQuestionnairePolicies).toEqual([]);
});

it('projects the supplied WAEPA Membership note through the existing page-note slot', () => {
  const note = 'Note: Receipt of Accelerated Death Benefits may affect eligibility for Public Assistance Programs and may be taxable\nNOTICE FOR NEW YORK RESIDENTS, THE POLICY CONTAINS A WAR RESTRICTION';
  const projected = publishedLibrary();
  for (const data of [catalog.data, projected.data])
    expect(resolvePrototypeLibrary(data, 'waepa', 'membership-note').content.pages.membership?.infoNote).toBe(note);
  expect(resolvePrototypeLibrary(catalog.data, 'waepa-gi', 'membership-note').content.pages.membership?.infoNote).not.toBe(note);
});

it('omits ATPE from ISI Trust Membership while keeping its association available to existing journeys', () => {
  const siteKey = 'isitrust';
  const atpe = 'association-of-texas-professional-educators';
  window.history.replaceState(null, '', `/membership?site=${siteKey}`);
  for (const data of [catalog.data, publishedLibrary().data]) {
    const library = resolvePrototypeLibrary(data, siteKey, 'membership-options');
    installPrototypeLibrary(library);
    const associations = library.associationContext.associations;
    expect(associations.some(association => association.id === atpe)).toBe(true);
    const question = getClientPageFields('membership').find(field => field.id === 'membership')!;
    const options = question.options;
    expect(options).toHaveLength(25);
    expect(options?.map(({ value, label }) => [value, label])).toEqual(
      associations.filter(association => association.id !== atpe).map(({ id, name }) => [id, name]),
    );
    expect(getFieldValidationRules(question).validate?.(atpe)).not.toBe(true);
    const saved = getClientPageFields('membership', { membership: atpe }).find(field => field.id === 'membership')!;
    expect(saved.options).toEqual(options);
    expect(saved.retainedOption).toEqual({ value: atpe, label: 'Association of Texas Professional Educators', outcome: 'member' });
    expect(getFieldValidationRules(saved).validate?.(atpe)).toBe(true);
    expect(evaluateConditionClause({ fieldId: 'membership', operator: 'outcome', value: ['member'] }, { membership: atpe }, [saved])).toBe(true);
  }
});

it('uses ISI Trust graded benefit life wording that matches its age rules', () => {
  for (const data of [catalog.data, publishedLibrary().data]) {
    const library = resolvePrototypeLibrary(data, 'isitrust', 'graded-benefit-presentation');
    const product = library.products.find(product => product.id === 'li-50plus');
    expect(product).toMatchObject({
      name: 'Group Graded Benefit Term Life Insurance',
      definition: expect.stringContaining('ages 18 through 64'),
    });
    expect(product?.requirements?.eligibility).toEqual(expect.arrayContaining([
      expect.objectContaining({ applicantType: 'member', minimumAgeYears: 18, maximumAgeYears: 64 }),
    ]));
  }
});

it('projects the confirmed ISI Trust site settings and all ten brochure links', () => {
  const siteKey = 'isitrust';
  const assignments = freshStartSource().siteProducts[siteKey].products;
  window.history.replaceState(null, '', `/eligibility?site=${siteKey}`);
  for (const data of [catalog.data, publishedLibrary().data]) {
    const library = resolvePrototypeLibrary(data, siteKey, 'isi-site-review');
    installPrototypeLibrary(library);
    expect(library.client.theme).toMatchObject({ type: 'preset', preset: 'default' });
    expect(library.products).toHaveLength(10);
    expect(library.client.coverages.productOrder).toEqual(Object.keys(assignments));
    for (const product of library.products) {
      expect(assignments[product.id]).toEqual(expect.objectContaining({ name: product.name, brochureUrl: expect.any(String) }));
      expect(product.brochureUrl).toBe(assignments[product.id].brochureUrl);
    }
    for (const productKey of ['li-group-term', 'li-10yr', 'li-20yr'])
      expect(resolveJourneyUnderwriting(library.site, productKey, 'member', 40, 100000, undefined, 'akron-bar-association')).toMatchObject({ pathway: 'QD' });
    expect(getClientPageFields('eligibility', { dependents: ['spouse'] }).map(field => field.id)).not.toContain('spouse-membership');
    expect(library.client.applicantExperience?.spouseEligibilityNoteSeverity).toBe('warning');
    expect(library.content.pages.eligibility?.sectionNotes?.spouseSection).toBe('If your spouse is also a member of a participating association, they may apply for coverage either as a member or as a spouse, but not both.');
    expect(resolveLifeAggregateParticipation(library.site)).toBe('individual-only');
    expect(library.site.configuration.lifeAggregates).toEqual([]);
    for (const page of ['beneficiary', 'payment'])
      expect(library.site.configuration.pages.find(row => row.key === page)?.requirement).toBe('optional');
  }
});

it.each(['waepa', 'waepa-gi'])('shares %s question participation across Quote and Coverage', site => {
  const library = resolvePrototypeLibrary(catalog.data, site, 'site-question-participation');
  const sections = library.site.configuration.pages.find(page => page.key === 'coverage')!.sections.map(section => section.definition.value);
  const coverageFields = resolveCoverageQuestionSections({ sections, selectedCategories: ['LI', 'DI'], coverageQuestions: library.client.coverageQuestions }, library).flatMap(section => section.fieldIds);
  const quoteFields = getQuoteQuestionFieldIds(library.client, ['LI', 'DI'], library);
  for (const fields of [coverageFields, quoteFields]) {
    expect(fields).not.toContain('gender');
    for (const id of ['smoker', 'tobacco-last-used', 'tobacco-products', 'spouse-smoker', 'spouse-tobacco-last-used', 'spouse-tobacco-products', 'self-employed-under-one-year'])
      expect(fields).not.toContain(id);
  }
  const asce = resolvePrototypeLibrary(catalog.data, 'asce', 'asce-question-participation');
  const asceSections = asce.site.configuration.pages.find(page => page.key === 'coverage')!.sections.map(section => section.definition.value);
  expect(resolveCoverageQuestionSections({ sections: asceSections, selectedCategories: ['DI'] }, asce).flatMap(section => section.fieldIds)).toContain('self-employed-under-one-year');
  expect(resolveCoverageQuestionSections({ sections: asceSections, selectedCategories: ['LI'] }, asce).flatMap(section => section.fieldIds)).toContain('smoker');
});

it.each(Object.keys(freshStartSource().siteApplication))('projects %s from authored assignments across Library, prototype and Storybook', site => {
  const products = expected[site as keyof typeof expected];
  const library = publishedLibrary();
  const prototype = resolvePrototypeLibrary(portalLibraryData(catalog.data), site, 'restored-sites');
  const reconstructed = resolvePrototypeLibrary(library.data, site, 'restored-sites');
  if (products) expect(prototype.products.map(product => product.id).sort()).toEqual([...products].sort());
  expect(prototype.products.length).toBeGreaterThan(0);
  for (const product of prototype.products) for (const amount of product.coverageAmounts ?? [])
    if (amount.scope?.applicantType) expect(product.applicants).toContain(amount.scope.applicantType);
  expect(reconstructed.products).toEqual(prototype.products);
  expect(reconstructed.client).toEqual(prototype.client);
  const story = templateSourceLibraries(catalog).find(example => example.site.siteKey === site)!;
  const boundValues = (library: typeof prototype) => Object.values(configurationBindings).map(path =>
    path.split('.').reduce<unknown>((value, key) => value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined, library.settings));
  expect(boundValues(reconstructed)).toEqual(boundValues(prototype));
  expect(boundValues(story)).toEqual(boundValues(prototype));
  expect(reconstructed.content).toEqual(prototype.content);
  expect(story.content).toEqual(prototype.content);
  for (const consumer of [reconstructed, story]) {
    expect(consumer.site.configuration.rules).toEqual(prototype.site.configuration.rules);
    expect(consumer.site.configuration.routing).toEqual(prototype.site.configuration.routing);
  }
  expect(reconstructed.fieldSurfaces).toEqual(prototype.fieldSurfaces);
  expect(prototype.pages.some(page => ['health-li', 'health-di', 'health-ci'].includes(page.id))).toBe(false);
  if (products) expect(prototype.site.configuration.pages.find(page => page.key === 'payment')?.requirement).toBe(site === 'ama-gi' ? 'none' : 'required');
  if (products) expect(prototype.client.tpaIntegration?.mode).toBe(site === 'ama' || site === 'ama-gi' ? 'coverage-verification' : 'membership-auto-approval');
});

it('restores the authored About AMA introduction only on the main AMA Site', () => {
  const prototype = resolvePrototypeLibrary(catalog.data, 'ama', 'ama-home');
  const story = templateSourceLibraries(catalog).find(example => example.site.siteKey === 'ama')!;
  const row = contentRows(publishedLibrary(), 'ama').find(item => item.key === 'home.client-section');
  expect(prototype.content.home.clientSection).toMatchObject({
    tagline: 'Helping physicians protect what matters most',
    paragraphs: [expect.stringContaining('AMA-sponsored insurance'), expect.stringContaining('AMA Insurance')],
  });
  expect(story.content.home.clientSection).toEqual(prototype.content.home.clientSection);
  expect(row).toMatchObject({ status: 'Site override', value: prototype.content.home.clientSection });
  expect(resolvePrototypeLibrary(catalog.data, 'ama-gi', 'ama-gi-home').content.home.clientSection)
    .toEqual({ tagline: '', paragraphs: [] });
});

it('uses the ABE Home title in the effective Site, Library and Storybook', () => {
  const title = 'High quality insurance and exclusive rates for members';
  expect(resolvePrototypeLibrary(catalog.data, 'abe', 'abe-home').content.home.hero.title).toBe(title);
  expect(templateSourceLibraries(catalog).find(example => example.site.siteKey === 'abe')?.content.home.hero.title).toBe(title);
  expect(contentRows(publishedLibrary(), 'abe').find(item => item.key === 'home.hero.title'))
    .toMatchObject({ status: 'Site override', value: title });
});

it('keeps GI assignments independent from standard WAEPA and the global template', () => {
  const source = freshStartSource();
  expect(Object.keys(source.siteApplication).sort()).toEqual(['aafpins', 'abe', 'ama', 'ama-gi', 'asce', 'asce-gi', 'avmalifetrust', 'avmalifetrustgrad', 'csea', 'isitrust', 'nso', 'waepa', 'waepa-gi']);
  const standard = resolvePrototypeLibrary(catalog.data, 'waepa', 'restored-sites');
  const gi = resolvePrototypeLibrary(catalog.data, 'waepa-gi', 'restored-sites');
  expect(standard.site.configuration.products.find(product => product.productKey === 'li-group-term')?.applicantRules.length).toBeGreaterThan(1);
  expect(gi.products[0].applicants).toEqual(['member']);
  expect(gi.client.features?.defaultTemplate).toBe('single');
  expect(gi.products[0].riders).toEqual([]);
  expect(gi.products[0].coverageAmounts).toEqual([{ scope: { applicantType: 'member' }, selections: [{ type: 'amountList', values: [100000] }] }]);
});

it('preserves conditional physician and federal-membership follow-ups through the shared fields', () => {
  window.history.replaceState(null, '', '/membership?site=ama');
  installPrototypeLibrary(resolvePrototypeLibrary(catalog.data, 'ama', 'restored-membership'));
  expect(getClientPageFields('membership', { membership: 'physician' }).some(field => field.id === 'ama-physician-first-name')).toBe(false);
  expect(getClientPageFields('membership', { membership: 'spouse' }).some(field => field.id === 'ama-physician-first-name')).toBe(true);

  window.history.replaceState(null, '', '/membership?site=waepa');
  installPrototypeLibrary(resolvePrototypeLibrary(catalog.data, 'waepa', 'restored-membership'));
  const former = getClientPageFields('membership', { membership: 'new', 'waepa-attestation': 'former-federal' });
  expect(former.some(field => field.id === 'waepa-declaration')).toBe(true);
  expect(former.some(field => field.id === 'waepa-employer' || field.id === 'waepa-retired-employer')).toBe(false);
  const employee = getClientPageFields('membership', { membership: 'new', 'waepa-attestation': 'federal-active' });
  expect(employee.some(field => field.id === 'waepa-employer')).toBe(true);
  const current = getClientPageFields('membership', { membership: 'current', 'waepa-attestation': 'federal-active' });
  expect(current.some(field => field.id === 'waepa-employer' || field.id === 'waepa-declaration')).toBe(false);
  expect(current.some(field => field.id === 'active-military')).toBe(true);
  expect(current.find(field => field.id === 'active-military')?.label).toBe('Are you on active duty in the Armed Forces?');
  const spouse = getClientPageFields('eligibility', { dependents: ['spouse'] }).find(field => field.id === 'spouse-membership');
  expect(spouse?.options?.map(option => option.value)).toEqual(['yes', 'no']);
  window.history.replaceState(null, '', '/membership?site=waepa-gi');
  installPrototypeLibrary(resolvePrototypeLibrary(catalog.data, 'waepa-gi', 'restored-membership'));
  expect(getClientPageFields('membership', { membership: 'yes' }).some(field => field.id === 'active-military')).toBe(true);
});

it('collects AMA disability inputs through shared questions and isolates existing benefits by product', () => {
  const library = resolvePrototypeLibrary(catalog.data, 'ama', 'restored-disability');
  installPrototypeLibrary(library);
  const sections = library.site.configuration.pages.find(page => page.key === 'coverage')!.sections.map(section => section.definition.value);
  const questions = resolveCoverageQuestionSections({ sections, selectedCategories: ['DI'] }, library).flatMap(section => section.fieldIds);
  expect(questions).toEqual(expect.arrayContaining(['actively-at-work', 'applicant-class', 'existing-step-rated-monthly-benefit', 'existing-level-rated-monthly-benefit']));
  expect(questions).not.toContain('hours-worked-per-week');
  const values = {
    membership: 'physician', 'birth-date': '1990-01-01', 'state-province': 'NY',
    'actively-at-work': 'yes', 'average-monthly-income': 15000, 'applicant-class': 'practicing',
    'existing-step-rated-monthly-benefit': 500, 'existing-level-rated-monthly-benefit': 0,
    coverageSelections: ['di-step-rated'], productApplicants: { 'di-step-rated': ['member'] },
    coverageAmounts: { 'di-step-rated:member': 2000 }, coverageWaitingPeriods: { 'di-step-rated:member': '60-days' },
  };
  expect(prototypeApplicantOperand(library, 'di-step-rated', 'member', values, 'existingMonthlyBenefit')).toBe(500);
  expect(prototypeApplicantOperand(library, 'di-level-rated', 'member', values, 'existingMonthlyBenefit')).toBe(0);
  const result = prototypeCoverageDecision('di-step-rated', 'member', values, []);
  expect(result?.messages).toEqual([]);
  expect(result?.amounts).toContain(2000);
});

it('rejects missing authored Associations for enrolled Sites even with a saved identity', () => {
  const source = structuredClone(freshStartSource());
  source.siteApplication['ama-gi'].records.sites[0].hostingAssociationId = 'missing-host';
  const missing = { ...catalog.data, sites: catalog.data.sites.filter(site => site.key !== 'ama-gi') };
  const message = 'Unavailable hosting Association: missing-host for Site ama-gi';
  expect(() => compileApplicationSiteIdentities(catalog.data, source)).toThrow(message);
  expect(() => compileApplicationSiteIdentities(missing, source)).toThrow(message);
  expect(() => compileApplicationSiteIdentities(missing, source, undefined, Object.keys(source.siteApplication))).toThrow(message);
  expect(() => compileApplicationSiteIdentities(missing, source, 'ama-gi')).toThrow(message);
});

it('uses the authored identity independently of any field assignments', () => {
  const source = structuredClone(freshStartSource());
  delete source.fields.sites.asce;
  const data = compileApplicationSiteIdentities({ ...catalog.data, sites: [] }, source, undefined, ['asce']);
  expect(data.sites.map(site => site.key)).toEqual(['asce']);
});

it('reconstructs authored enrollment without saved Site rows and honors explicit inspection scope', () => {
  const missing = { ...catalog, data: { ...catalog.data, sites: [] } };
  const restored = projectLibraryCatalog(missing);
  expect(restored.data.sites.map(site => site.key).sort()).toEqual(Object.keys(freshStartSource().siteApplication).sort());
  expect(resolvePrototypeLibrary(restored.data, 'asce', 'restored-enrollment').products).toEqual(resolvePrototypeLibrary(missing.data, 'asce', 'restored-enrollment').products);
  const scoped = projectLibraryCatalog(missing, ['ama']);
  expect(scoped.data.sites.map(site => site.key)).toEqual(['ama']);
  expect(templateSourceLibraries(scoped).map(library => library.site.siteKey)).toEqual(['ama']);
  expect(scoped.data.configurationDefinitions.some(row => row.key === 'shared.review-policy')).toBe(true);
  expect(projectLibraryCatalog(missing, []).data.sites).toEqual([]);
  expect(projectLibraryCatalog(missing, ['asce-default']).data.sites.map(site => site.key)).toEqual(['asce']);
  expect(templateSourceLibraries(missing).map(library => library.site.siteKey).sort()).toEqual(restored.data.sites.map(site => site.key).sort());
});
