import { templateSourceLibraries } from '../dev/storybook/globalTemplate';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';
import { freshStartSource } from './freshStartCatalog';
import { installPrototypeLibrary, resolvePrototypeLibrary } from './prototypeLibrary';
import { projectLibraryCatalog, type LibraryCatalog } from '../services/libraryCatalogService';
import { portalLibraryData } from './portalLibraryScope';
import { getClientPageFields } from '../config/clientFields/getClientPageFields';
import { getActiveClientCoverages } from '../config/client/getActiveClientCoverages';
import { getCoverageAmountChoices } from '../utils/coverageAmounts';
import { evaluateEligibility } from './coverageRequirements';
import { resolveNormalizedBenefit } from './benefitPolicy';
import { resolveNormalizedAmountCap } from './amountCapPolicy';
import { prototypeCoverageDecision } from './prototypeCoverageDecision';
import { prototypeApplicantOperand } from './prototypeApplicantOperands';
import { resolveCoverageQuestionSections } from '../config/resolvers/resolveCoverageQuestionSections';
import { getQuoteQuestionFieldIds } from '../config/fields/homeQuoteFields';
import { applicationRiderOptions, reconcileApplicationRiders } from './applicationRiders';
import { getRiderOnlyOptions } from './coverageRiderOnly';
import { financialQuestionnaireForApplication } from './financialQuestionnaire';
import { buildSelectedCoverageEntries } from '../utils/coverageDecisions';
import { beneficiaryQuestionsEnabled, collectsBeneficiaries } from './beneficiaryParticipation';
import { beneficiaryDesignationNote } from './beneficiaryNotes';
import { resolveNormalizedResidency } from './residencyPolicy';
import { resolveCoverageJourneyPolicy } from './coverageJourneyPolicy';
import { resolveJourneyUnderwriting } from './coverageJourneyUnderwriting';
import { resolveQuestionParticipation } from './coverageJourney';
import { coverageProductRows } from '../pages/admin/library/coverageProductRows';
import { orderCoveragePresentation } from './coveragePresentation';
import { isSelectionPolicy, reconcileCoverageSelection } from './coverageSelectionPolicy';

const catalog = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')) as LibraryCatalog;
let projected: LibraryCatalog | undefined;
const publishedLibrary = () => projected ??= projectLibraryCatalog(catalog);
const expected = {
  ama: ['li-term', 'li-10yr', 'li-15yr', 'li-20yr', 'li-preferred', 'li-premier-accident', 'di-step-rated', 'di-level-rated', 'oo-office-overhead', 'sh-hospital-income'],
  waepa: ['li-group-term', 'di-short-term'],
  'waepa-gi': ['li-group-term'],
  'ama-gi': ['li-term', 'di-short-term'],
};
afterEach(() => installPrototypeLibrary(null));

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
  expect(prototype.content.home.hero.title).toBe('Graduate Guarantee Acceptance Program');
  expect(story.products).toEqual(prototype.products);
  expect(rows.map(row => [row.id, row.name]).sort()).toEqual(prototype.products.map(product => [product.id, product.name]).sort());
  expect(rows).toHaveLength(10);
  expect(rows.every(row => !!row.brochureUrl && !/Basic Protection Package/.test(row.name))).toBe(true);
  expect(rows.find(row => row.id === 'di-ltd')?.gNumbers.inline).toContain('G-14884-00');
  expect(rows.find(row => row.id === 'li-group-term')?.aggregateDetails).toContain('$2,000,000');
  expect(rows.find(row => row.id === 'li-group-term')?.aggregateDetails).toContain('$1,000,000');

  for (const [key, spouseMinimum, maximumAge] of [['li-group-term', 50000, 69], ['li-10yr', 100000, 69], ['li-20yr', 100000, 59]] as const) {
    const product = prototype.products.find(product => product.id === key)!;
    const schedule = (min: number, max: number) => Array.from({ length: (max - min) / 10000 + 1 }, (_, index) => min + index * 10000);
    expect(getCoverageAmountChoices(product, 'member')).toEqual(schedule(100000, 2000000));
    expect(getCoverageAmountChoices(product, 'spouse')).toEqual(schedule(spouseMinimum, 1000000));
    expect(getCoverageAmountChoices(product, 'child')).toEqual([5000, 10000]);
    for (const adult of ['member', 'spouse'] as const) {
      expect(evaluateEligibility(product.requirements, adult, { ageYears: maximumAge })).toBe('eligible');
      expect(evaluateEligibility(product.requirements, adult, { ageYears: maximumAge + 1 })).toBe('ineligible');
    }
    expect(evaluateEligibility(product.requirements, 'child', { ageDays: 13, ageYears: 0 })).toBe('ineligible');
    expect(evaluateEligibility(product.requirements, 'child', { ageDays: 14, ageYears: 0 })).toBe('eligible');
    expect(evaluateEligibility(product.requirements, 'child', { ageDays: 8400, ageYears: 23 })).toBe('ineligible');
  }
  for (const [key, maximumAge] of [
    ['li-add', 64], ['di-ltd', 69], ['di-ltd-plus', 49], ['di-short-term', 64],
    ['sh-critical-illness', 64], ['oo-professional', 69], ['sh-hospital-income', 64],
  ] as const) {
    const product = prototype.products.find(product => product.id === key)!;
    for (const adult of product.applicants.filter(applicant => applicant !== 'child')) {
      expect(evaluateEligibility(product.requirements, adult, { ageYears: 16 })).toBe('ineligible');
      expect(evaluateEligibility(product.requirements, adult, { ageYears: maximumAge })).toBe('eligible');
      expect(evaluateEligibility(product.requirements, adult, { ageYears: maximumAge + 1 })).toBe('ineligible');
    }
  }
  const hospital = prototype.products.find(product => product.id === 'sh-hospital-income')!;
  expect(getCoverageAmountChoices(hospital, 'member')).toEqual([100, 150, 200, 250, 300, 350, 400]);
  expect(getCoverageAmountChoices(hospital, 'spouse')).toEqual(getCoverageAmountChoices(hospital, 'member'));
  expect(getCoverageAmountChoices(hospital, 'child')).toEqual([100, 150, 200]);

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

it('matches the Graduate workbook applicant, residency, beneficiary and payment scopes', () => {
  const graduate = resolvePrototypeLibrary(catalog.data, 'avmalifetrustgrad', 'graduate-workbook-policies');
  const lifeProducts = ['li-10yr', 'li-20yr', 'li-group-term'];
  const studentLoanAndOtherMemberProducts = ['di-ltd-plus', 'di-short-term', 'oo-professional'];
  const criticalIllnessExclusions = ['CA', 'CT', 'IN', 'MD', 'MN', 'MT', 'NH', 'NY', 'OH', 'UT', 'VT', 'WA'];
  expect([...new Set(graduate.products.map(product => product.categoryId))].sort()).toEqual(['AD', 'DI', 'LI', 'OO', 'SH']);
  const productKeys = ['li-group-term', 'li-10yr', 'li-20yr'];
  expect(graduate.site.configuration.lifeAggregates).toMatchObject([{ value: { groups: [{ productKeys }, { productKeys }] } }]);
  for (const product of graduate.products) {
    const adultBeneficiary = lifeProducts.includes(product.id) || product.id === 'li-add';
    expect(product.applicants.includes('child'), product.id).toBe(lifeProducts.includes(product.id) || product.id === 'sh-hospital-income');
    expect(product.applicants.includes('spouse'), product.id).toBe(!studentLoanAndOtherMemberProducts.includes(product.id));
    for (const applicant of product.applicants) {
      expect(collectsBeneficiaries(graduate.site, product.id, product.categoryId, applicant)).toBe(adultBeneficiary && applicant !== 'child');
      for (const jurisdiction of ['US-IL', 'US-PR', 'US-DC']) {
        expect(resolveNormalizedResidency(graduate.site, product.id, applicant, { jurisdiction }).allowed).toBe(true);
      }
      for (const jurisdiction of ['US-GU', 'US-VI', 'US-AA', 'US-AP', 'CA-QC']) {
        expect(resolveNormalizedResidency(graduate.site, product.id, applicant, { jurisdiction }).allowed).toBe(false);
      }
      for (const state of criticalIllnessExclusions) {
        expect(resolveNormalizedResidency(graduate.site, product.id, applicant, { jurisdiction: `US-${state}` }).allowed).toBe(product.id !== 'sh-critical-illness');
      }
    }
    const payment = resolveCoverageJourneyPolicy(graduate.site, product.id)!.payment;
    if (product.id === 'li-10yr' || product.id === 'li-20yr') {
      expect(payment).toMatchObject({ collection: 'required', defaultMethod: 'bill-me', defaultFrequency: 'semiannual', synchronizeAcrossProducts: true });
      expect(payment.methods).toEqual([
        { method: 'bank-account', frequencies: ['monthly'] },
        { method: 'bill-me', frequencies: ['monthly', 'quarterly', 'semiannual', 'annual'] },
      ]);
    } else {
      expect(payment.collection).toBe('none');
    }
  }
  expect(graduate.site.configuration.pages.find(page => page.key === 'payment')?.requirement).toBe('optional');

  const criticalIllness = graduate.products.find(product => product.id === 'sh-critical-illness')!;
  expect(getCoverageAmountChoices(criticalIllness, 'member')).toEqual(Array.from({ length: 19 }, (_, i) => 10000 + i * 5000));
  expect(resolveJourneyUnderwriting(graduate.site, criticalIllness.id, 'member', 30, 10000)).toMatchObject({ pathway: 'GI', healthPage: null });
  expect(resolveJourneyUnderwriting(graduate.site, criticalIllness.id, 'member', 30, 15000)).toMatchObject({ pathway: 'FUW' });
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

it('applies the AMA workbook product order across its active categories', () => {
  const ama = resolvePrototypeLibrary(publishedLibrary().data, 'ama', 'ama-product-order');
  const ordered = orderCoveragePresentation(ama.products, ama.client.coverages);
  expect(ordered.products.map(product => product.id)).toEqual([
    'li-20yr', 'li-15yr', 'li-10yr', 'li-term', 'li-preferred', 'li-premier-accident',
    'di-step-rated', 'di-level-rated', 'oo-office-overhead', 'sh-hospital-income',
  ]);
}, 60000);

it('uses WAEPA rider thresholds, member-only ABI and base-only CIR across Library and prototype', () => {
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
          expect(applicationRiderOptions(product, product.riders!.find(rider => rider.id === 'abi')!, applicant, facts, { purpose }).available).toBe(abi && applicant === 'member');
        }
      }
    }
    const values = { coverageAmounts: { 'li-group-term:member': 50000 }, coverageRiders: { 'li-group-term:cir:member': true, 'li-group-term:abi:member': true } };
    expect(reconcileApplicationRiders([product], values, { purpose: 'quote' }).coverageRiders).toEqual({ 'li-group-term:cir:member': true });
    expect(reconcileApplicationRiders([product], { ...values, coverageAmounts: { 'li-group-term:member': 25000 } }, { purpose: 'quote' }).coverageRiders).toEqual({});
    const stale = { dependents: ['spouse'], 'birth-date': '1990-01-01', 'spouse-birth-date': '1990-01-01', 'state-province': 'VA', coverageAmounts: { 'li-group-term:member': 100000, 'li-group-term:spouse': 100000 }, coverageRiders: { 'li-group-term:abi:member': true, 'li-group-term:abi:spouse': true } };
    expect(reconcileApplicationRiders([product], stale).coverageRiders).toEqual({ 'li-group-term:abi:member': true });
    const policy = library.site.configuration.products.find(row => row.productKey === product.id)?.selectionPolicies[0].value;
    if (!isSelectionPolicy(policy)) throw new Error('Missing WAEPA Life selection policy');
    for (const [ageYears, baseAmount, available] of [[49, 1750000, true], [50, 1750000, false], [49, 1775000, false]] as const) {
      const result = reconcileCoverageSelection(policy, { mode: 'new', applicantKey: 'member', ageYears, baseAmount, jurisdiction: 'US-VA' }, { riders: ['rider.waepa.r16a'], riderAmounts: {} });
      expect(result.election.riders.includes('rider.waepa.r16a')).toBe(available);
    }
  }
  const abi = coverageProductRows(publishedLibrary().data, 'waepa').find(row => row.id === 'li-group-term')?.riderDetails.find(rider => rider.id === 'abi');
  expect(abi).toMatchObject({ applicants: ['Member'], codes: 'R16a' });
});

it('uses the WAEPA Main Disability age limit, amount schedule and verified identifiers', () => {
  const waepa = resolvePrototypeLibrary(publishedLibrary().data, 'waepa', 'waepa-main-products');
  const life = waepa.products.find(product => product.id === 'li-group-term')!;
  const disability = waepa.products.find(product => product.id === 'di-short-term')!;
  expect(life).toMatchObject({ gNumber: { primary: 'G-30280-0' }, planCode: { primary: '101' }, applicants: ['member', 'spouse', 'child'] });
  for (const [age, member, spouse] of [[60, 1200000, 500000], [64, 1200000, 500000], [65, 550000, 275000], [69, 550000, 275000]]) {
    expect(resolveNormalizedAmountCap(waepa.site, life.id, 'member', age).maximum).toBe(member);
    expect(resolveNormalizedAmountCap(waepa.site, life.id, 'spouse', age).maximum).toBe(spouse);
  }
  expect(disability).toMatchObject({ gNumber: { primary: 'G-30281-0' }, planCode: { primary: '401' }, groupPolicySitus: 'VA', applicants: ['member'] });
  expect(getCoverageAmountChoices(disability)).toEqual(Array.from({ length: 65 }, (_, i) => (i + 1) * 100));
  const benefit = resolveNormalizedBenefit(waepa.site, disability.id, 'member', { ageYears: 64, monthlyIncome: 5000 });
  expect(benefit).toMatchObject({ status: 'resolved', allowed: true, maximum: 3000 });
  expect(benefit.waitingPeriods?.map(period => period.key)).toEqual(['14-days', '30-days']);
  expect(waepa.content.pages.eligibility?.sectionNotes?.childSection).toBe('Children can be covered through age 25.');
  for (const ageYears of [18, 64]) expect(evaluateEligibility(disability.requirements, 'member', { ageYears, workHoursPerWeek: 30 })).toBe('eligible');
  for (const ageYears of [17, 65, 69]) expect(evaluateEligibility(disability.requirements, 'member', { ageYears, workHoursPerWeek: 30 })).toBe('ineligible');
  expect(evaluateEligibility(disability.requirements, 'member', { ageYears: 40, workHoursPerWeek: 29 })).toBe('ineligible');
  for (const [product, blocked] of [[life, ['DE', 'MT', 'NC', 'NY', 'OH', 'OR', 'LA']], [disability, ['LA', 'NV', 'OR', 'NH', 'VT', 'PR', 'GU']]] as const) {
    const residency = (jurisdiction: string, activeMilitary: boolean) => resolveNormalizedResidency(waepa.site, product.id, 'member', { jurisdiction, activeMilitary });
    expect(residency('US-VA', false).allowed).toBe(true);
    expect(residency('US-VA', true).allowed).toBe(false);
    for (const code of blocked) expect(residency(`US-${code}`, false).allowed).toBe(false);
    const billing = resolveCoverageJourneyPolicy(waepa.site, product.id)!;
    expect(billing.payment).toMatchObject({ collection: 'required', defaultFrequency: 'monthly', frequencyLocked: true, methods: [
      { method: 'bank-account', frequencies: ['monthly'] }, { method: 'credit-card', frequencies: ['monthly'] },
    ] });
    expect(billing.billing.feePerCollection).toMatchObject({ 'bank-account': 0, 'credit-card': 0 });
  }
}, 60000);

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

it.each(['waepa', 'waepa-gi'])('shares %s question participation across Quote and Coverage', site => {
  const library = resolvePrototypeLibrary(catalog.data, site, 'site-question-participation');
  const sections = library.site.configuration.pages.find(page => page.key === 'coverage')!.sections.map(section => section.definition.value);
  const coverageFields = resolveCoverageQuestionSections({ sections, selectedCategories: ['LI', 'DI'], coverageQuestions: library.client.coverageQuestions }, library).flatMap(section => section.fieldIds);
  const quoteFields = getQuoteQuestionFieldIds(library.client, ['LI', 'DI'], library);
  for (const fields of [coverageFields, quoteFields]) {
    expect(fields).toContain('gender');
    for (const id of ['smoker', 'tobacco-last-used', 'tobacco-products', 'spouse-smoker', 'spouse-tobacco-last-used', 'spouse-tobacco-products', 'self-employed-under-one-year'])
      expect(fields).not.toContain(id);
  }
  const asce = resolvePrototypeLibrary(catalog.data, 'asce', 'asce-question-participation');
  const asceSections = asce.site.configuration.pages.find(page => page.key === 'coverage')!.sections.map(section => section.definition.value);
  expect(resolveCoverageQuestionSections({ sections: asceSections, selectedCategories: ['DI'] }, asce).flatMap(section => section.fieldIds)).toContain('self-employed-under-one-year');
  expect(resolveCoverageQuestionSections({ sections: asceSections, selectedCategories: ['LI'] }, asce).flatMap(section => section.fieldIds)).toContain('smoker');
});

it.each(Object.keys(freshStartSource().fields.sites))('projects %s from authored assignments across Library and prototype', site => {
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
  expect(reconstructed.content).toEqual(prototype.content);
  expect(reconstructed.fieldSurfaces).toEqual(prototype.fieldSurfaces);
  const membership = prototype.site.configuration.pages.find(page => page.key === 'membership')!;
  expect(membership.fields.find(field => field.key === 'email')).toMatchObject({ included: true, definition: { required: true } });
  expect(membership.fields.some(field => field.key === 'spouse-email' && field.included)).toBe(false);
  const contact = prototype.site.configuration.pages.find(page => page.key === 'contact')!;
  expect(contact.fields.some(field => field.key === 'email' && field.included)).toBe(false);
  if (prototype.products.some(product => product.applicants.includes('spouse'))) {
    expect(contact.fields.find(field => field.key === 'spouse-email')).toMatchObject({ included: true });
  }
  expect(prototype.pages.some(page => ['health-li', 'health-di', 'health-ci'].includes(page.id))).toBe(false);
  if (products) expect(prototype.site.configuration.pages.find(page => page.key === 'payment')?.requirement).toBe(site === 'ama-gi' ? 'none' : 'required');
  if (products) expect(prototype.client.tpaIntegration?.mode).toBe(site === 'ama' || site === 'ama-gi' ? 'coverage-verification' : 'membership-auto-approval');
});

it('keeps GI assignments independent from standard WAEPA and the global template', () => {
  const source = freshStartSource();
  expect(Object.keys(source.fields.sites).sort()).toEqual(['abe', 'ama', 'ama-gi', 'asce', 'avmalifetrust', 'avmalifetrustgrad', 'csea', 'isitrust', 'nso', 'waepa', 'waepa-gi']);
  const standard = resolvePrototypeLibrary(catalog.data, 'waepa', 'restored-sites');
  const gi = resolvePrototypeLibrary(catalog.data, 'waepa-gi', 'restored-sites');
  expect(standard.site.configuration.products.find(product => product.productKey === 'li-group-term')?.applicantRules.length).toBeGreaterThan(1);
  expect(gi.products[0].applicants).toEqual(['member']);
  expect(gi.client.features?.defaultTemplate).toBe('single');
  expect(gi.products[0].riders).toEqual([]);
  expect(gi.products[0].coverageAmounts).toEqual([{ scope: { applicantType: 'member' }, selections: [{ type: 'amountList', values: [100000] }] }]);
});

it('projects the common and Site-specific Beneficiary statements from current page assignments', () => {
  const source = freshStartSource();
  for (const [site, product, applicant, slot] of [
    ['abe', 'li-10yr', 'spouse', 'beneficiary.note.new-insurance'],
    ['waepa-gi', 'li-group-term', 'member', 'beneficiary.note.replaces-prior'],
  ] as const) {
    const library = resolvePrototypeLibrary(publishedLibrary().data, site, 'beneficiary-note-workbook');
    expect(beneficiaryDesignationNote(library.site, product, applicant)).toBe(source.content[slot]);
    expect(beneficiaryDesignationNote(library.site, product, 'child')).toBeNull();
  }
  for (const [site, product, wording] of [
    ['ama-gi', 'li-term', 'under this insurance plan and I hereby revoke'],
    ['csea', 'li-add', 'with respect to this AD&D insurance coverage'],
  ] as const) {
    const library = resolvePrototypeLibrary(publishedLibrary().data, site, 'beneficiary-note-workbook');
    expect(beneficiaryDesignationNote(library.site, product, 'member')).toContain(wording);
  }
}, 60000);

it('applies the WAEPA GI workbook underwriting, residency, questions and payment', () => {
  const gi = resolvePrototypeLibrary(publishedLibrary().data, 'waepa-gi', 'waepa-gi-main');
  const product = gi.products[0];
  const journey = resolveCoverageJourneyPolicy(gi.site, product.id)!;
  const membership = gi.site.configuration.pages.find(page => page.key === 'membership')!;
  const profile = gi.site.configuration.pages.find(page => page.key === 'profile')!;
  expect(membership.fields.some(field => field.key === 'member-id' && field.included)).toBe(false);
  expect(profile.fields.find(field => field.key === 'social-security-number')).toMatchObject({ included: true, definition: { required: true } });
  const residency = (jurisdiction: string, activeMilitary?: boolean) => resolveNormalizedResidency(gi.site, product.id, 'member', { jurisdiction, activeMilitary });
  expect(residency('US-VA', false)).toMatchObject({ allowed: true, status: 'resolved' });
  expect(residency('US-VA', true)).toMatchObject({ allowed: false, status: 'resolved' });
  expect(residency('US-VA')).toMatchObject({ allowed: false, status: 'needs-information' });
  for (const code of ['US-LA', 'US-VI', 'CA-QC']) expect(residency(code, false).allowed).toBe(false);
  for (const age of [18, 39]) expect(resolveJourneyUnderwriting(gi.site, product.id, 'member', age, 100000)).toMatchObject({ pathway: 'GI', healthPage: null });
  for (const age of [17, 40]) expect(resolveJourneyUnderwriting(gi.site, product.id, 'member', age, 100000).status).toBe('unresolved');
  for (const mode of ['new', 'increase'] as const) {
    const attestation = journey.questions.find(question => question.modes.includes(mode))!.attestationKey;
    const questions = resolveQuestionParticipation(gi.site, product.id, 'member', mode, { smoker: 'yes' }, [attestation], [], 'GI');
    expect(questions).toMatchObject({ status: 'resolved', healthPage: null, activeFields: [] });
    expect(questions.cleanedAnswers).toEqual({});
  }
  expect(collectsBeneficiaries(gi.site, product.id, product.categoryId, 'member')).toBe(true);
  expect(gi.site.configuration.pages.find(page => page.key === 'beneficiary')?.requirement).toBe('required');
  expect(journey.payment).toMatchObject({ collection: 'required', defaultFrequency: 'monthly', frequencyLocked: true, methods: [
    { method: 'bank-account', frequencies: ['monthly'] },
    { method: 'credit-card', frequencies: ['monthly'] },
  ] });
  expect(journey.billing.feePerCollection).toMatchObject({ 'bank-account': 0, 'credit-card': 0 });
}, 60000);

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
  const associate = getClientPageFields('membership', { membership: 'new', 'waepa-attestation': 'child-associate' });
  expect(associate.map(field => field.id)).toEqual(expect.arrayContaining(['waepa-member-first-name', 'waepa-member-last-name']));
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

it('reconstructs authored enrollment without saved Site rows and honors explicit inspection scope', () => {
  const missing = { ...catalog, data: { ...catalog.data, sites: [] } };
  const restored = projectLibraryCatalog(missing);
  expect(restored.data.sites.map(site => site.key).sort()).toEqual(Object.keys(freshStartSource().fields.sites).sort());
  expect(resolvePrototypeLibrary(restored.data, 'asce', 'restored-enrollment').products).toEqual(resolvePrototypeLibrary(missing.data, 'asce', 'restored-enrollment').products);
  const scoped = projectLibraryCatalog(missing, ['ama']);
  expect(scoped.data.sites.map(site => site.key)).toEqual(['ama']);
  expect(templateSourceLibraries(scoped).map(library => library.site.siteKey)).toEqual(['ama']);
  expect(scoped.data.configurationDefinitions.some(row => row.key === 'shared.review-policy')).toBe(true);
  expect(projectLibraryCatalog(missing, []).data.sites).toEqual([]);
  expect(projectLibraryCatalog(missing, ['asce-default']).data.sites.map(site => site.key)).toEqual(['asce']);
  expect(templateSourceLibraries(missing).map(library => library.site.siteKey).sort()).toEqual(restored.data.sites.map(site => site.key).sort());
});
