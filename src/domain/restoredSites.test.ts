import { templateSourceLibraries } from '../dev/storybook/globalTemplate';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';
import { freshStartSource, withFreshStartCatalog } from './freshStartCatalog';
import { installPrototypeLibrary, resolveCompiledPrototypeLibrary, resolvePrototypeLibrary } from './prototypeLibrary';
import { projectLibraryCatalog, type LibraryCatalog } from '../services/libraryCatalogService';
import { prototypeCatalogData, validateSharedCatalog } from '../persistence/sharedCatalog';
import { portalLibraryData } from './portalLibraryScope';
import { getClientPageFields } from '../config/clientFields/getClientPageFields';
import { getActiveClientCoverages } from '../config/client/getActiveClientCoverages';
import { getCoverageAmountChoices } from '../utils/coverageAmounts';
import { coverageRelationshipErrors, evaluateEligibility } from './coverageRequirements';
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
import { resolveFlowGate } from '../config/flowGates';
import { evaluateCoverageHousehold } from './coverageHousehold';
import { createMockPolicyVerificationService, type VerifiedPolicy } from './policyVerification';
import { createCoverageJourneyFixture } from '../dev/utils/coverageScenario';
import { libraryRequirementRows } from '../pages/admin/library/libraryRequirementRows';

const catalog = { ...validateSharedCatalog(JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'))), revision: 'restored-sites' };
let projected: LibraryCatalog | undefined;
const publishedLibrary = () => projected ??= projectLibraryCatalog(catalog);
let applicantCatalog: ReturnType<typeof prototypeCatalogData> | undefined;
const publishedPrototype = () => applicantCatalog ??= withFreshStartCatalog(
  prototypeCatalogData(catalog), undefined, catalog.siteScope,
);
let publicApplicantCatalog: typeof catalog.data | undefined;
const publishedPublicPrototype = () => publicApplicantCatalog ??= portalLibraryData({ ...catalog.data, ...publishedPrototype() });
const expected = {
  ama: ['li-term', 'li-10yr', 'li-15yr', 'li-20yr', 'li-preferred', 'li-premier-accident', 'di-step-rated', 'di-level-rated', 'oo-office-overhead', 'sh-hospital-income'],
  waepa: ['li-group-term', 'di-short-term'],
  'waepagi': ['li-group-term'],
  'amagi': ['li-term', 'di-short-term'],
};
afterEach(() => installPrototypeLibrary(null));

it.each([
  ['abe', 11, 'di-ltd-plus', 'G-29900-0', '601-b'],
  ['ama', 10, 'li-preferred', 'G-30610-0', '101-b'],
  ['avmalifetrust', 11, 'sh-hospital-income', 'G-14884-9', '303'],
  ['isitrust', 10, 'li-group-term', 'G-31136-0', '101'],
] as const)('projects the audited %s portfolio identifiers from the Site source', (site, count, key, gNumber, planCode) => {
  const projected = resolvePrototypeLibrary(publishedLibrary().data, site, 'workbook-main-identifiers');
  expect(projected.products).toHaveLength(count);
  expect(projected.products.find(product => product.id === key)).toMatchObject({ gNumber: { primary: gNumber }, planCode: { primary: planCode }, groupPolicySitus: 'IL' });
  for (const product of projected.products) {
    if (site === 'ama' && product.id === 'sh-hospital-income') expect(product.groupPolicySitus).toBeUndefined();
    else expect(product.groupPolicySitus).toBe('IL');
  }
}, 60000);

it('keeps both AVMA Basic Protection Packages planned across current consumers', () => {
  const site = 'avmalifetrust';
  const stale = structuredClone(catalog);
  const identity = stale.data.sites.find(row => row.key === site)!;
  stale.data.siteProducts.find(row => row.siteId === identity.id && row.productKey === 'li-term')!.enabled = true;
  const documentKey = `${site}.product.li-term.brochure`;
  stale.data.siteDocuments.push({ id: documentKey, key: documentKey, siteKey: site, documentKey: 'product.li-term.brochure', position: 2 });
  const constraintKey = `${site}.li-term.reviewed-age.member`;
  stale.data.eligibilityConstraints.push({
    id: constraintKey, key: constraintKey, siteKey: site, productKey: 'li-term', applicantTypeKey: 'member',
    minimumAgeDays: null, minimumAgeYears: 17, maximumAgeYears: 69, studentMaximumAgeYears: null, minimumWorkHours: 20,
  });
  const prototype = resolvePrototypeLibrary(stale.data, site, 'workbook-planned-bpp');
  expect(prototype.products.some(product => product.id === 'li-term')).toBe(false);
  expect(templateSourceLibraries({ ...stale, siteScope: [site] })[0].products.some(product => product.id === 'li-term')).toBe(false);
  const library = projectLibraryCatalog(stale, [site]);
  expect(library.data.siteDocuments.some(row => row.key === documentKey)).toBe(false);
  expect(library.data.siteDocuments.some(row => row.siteKey === site && row.documentKey === 'product.li-10yr.brochure')).toBe(true);
  expect(library.data.eligibilityConstraints.some(row => row.key === constraintKey)).toBe(false);
  expect(libraryRequirementRows(stale, site).find(row => row.key === 'avma-standard-basic-protection-package')?.status).toBe('Planned');
  expect(libraryRequirementRows(catalog, 'avmalifetrustgrad').find(row => row.key === 'basic-protection-package')?.status).toBe('Planned');
}, 60000);

it('retains ABE approved mock Payment, adult Beneficiary and member financial participation', () => {
  const abe = resolvePrototypeLibrary(publishedLibrary().data, 'abe', 'abe-current-workbook-review');
  expect(abe.site.configuration.pages.find(page => page.key === 'payment')?.requirement).toBe('optional');
  const sections = abe.site.configuration.pages.find(page => page.key === 'coverage')!.sections.map(section => section.definition.value);
  expect(resolveCoverageQuestionSections({ sections, selectedCategories: ['SH'] }, abe).flatMap(section => section.fieldIds)).toContain('smoker');
  for (const product of abe.products) {
    for (const applicant of product.applicants) {
      expect(collectsBeneficiaries(abe.site, product.id, product.categoryId, applicant)).toBe(applicant !== 'child' && ['LI', 'AD'].includes(product.categoryId));
    }
    expect(resolveCoverageJourneyPolicy(abe.site, product.id)?.payment).toMatchObject({
      collection: 'optional', methods: [
        { method: 'bank-account', frequencies: ['monthly'] },
        { method: 'bill-me', frequencies: ['quarterly', 'semiannual', 'annual'] },
      ],
    });
  }
  expect(abe.site.configuration.lifeAggregates).toMatchObject([{ value: { groups: [{ maximum: 2000000, productKeys: ['li-term', 'li-10yr', 'li-20yr', 'li-50plus'] }] } }]);
  const values = { coverageSelections: ['di-ltd', 'di-mtd', 'oo-professional'], productApplicants: { 'di-ltd': ['member'], 'di-mtd': ['member'], 'oo-professional': ['member'] }, coverageAmounts: { 'di-ltd:member': 4000, 'di-mtd:member': 3000, 'oo-professional:member': 2000 } };
  const questionnaire = (mtd: number) => {
    const applied = { ...values, coverageAmounts: { ...values.coverageAmounts, 'di-mtd:member': mtd } };
    return financialQuestionnaireForApplication(abe.site.configuration, buildSelectedCoverageEntries(applied, abe.products), applied);
  };
  expect(questionnaire(3000)).toBe(true);
  expect(questionnaire(2900)).toBe(false);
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
    const mappings = resolveCoverageJourneyPolicy(library.site, product.id)!.mappings;
    for (const mapping of mappings) {
      expect(Object.hasOwn(mapping.riderCodes, 'rider.waepa.r16a')).toBe(mapping.when.applicantKey === 'member');
    }
    for (const [ageYears, baseAmount, available] of [[49, 1750000, true], [50, 1750000, false], [49, 1775000, false]] as const) {
      const result = reconcileCoverageSelection(policy, { mode: 'new', applicantKey: 'member', ageYears, baseAmount, jurisdiction: 'US-VA' }, { riders: ['rider.waepa.r16a'], riderAmounts: {} });
      expect(result.election.riders.includes('rider.waepa.r16a')).toBe(available);
    }
  }
  const abi = coverageProductRows(publishedLibrary().data, 'waepa').find(row => row.id === 'li-group-term')?.riderDetails.find(rider => rider.id === 'abi');
  expect(abi).toMatchObject({ applicants: ['Member'], codes: 'R16a' });
});

it('applies NSO workbook identities, age 64 Disability and Senior Term Health through the shared projection', () => {
  const nso = resolvePrototypeLibrary(publishedLibrary().data, 'nso', 'nso-workbook');
  installPrototypeLibrary(nso);
  window.history.replaceState(null, '', '/profile?site=nso');
  const identifiers = {
    'li-term': ['G-30330-0', '101'], 'li-50plus': ['G-30334-0', '153'],
    'li-add': ['G-30331-0', '999'], 'di-ltd': ['G-30336-0', '601'],
    'li-10yr': ['G-30332-0', '102'], 'li-20yr': ['G-30333-0', '121'],
  };
  expect(nso.products).toHaveLength(Object.keys(identifiers).length);
  for (const product of nso.products) {
    const [gNumber, planCode] = identifiers[product.id as keyof typeof identifiers];
    expect(product).toMatchObject({ gNumber: { primary: gNumber }, planCode: { primary: planCode }, groupPolicySitus: 'AL' });
    expect(resolveNormalizedResidency(nso.site, product.id, 'member', { jurisdiction: 'US-CA' }).allowed).toBe(true);
    for (const code of ['US-AL', 'US-NY', 'US-VT']) expect(resolveNormalizedResidency(nso.site, product.id, 'member', { jurisdiction: code }).allowed).toBe(false);
    const payment = resolveCoverageJourneyPolicy(nso.site, product.id)!.payment;
    expect(payment).toMatchObject({ collection: 'required', synchronizeAcrossProducts: true, methods: [
      { method: 'bank-account', frequencies: ['monthly', 'quarterly', 'semiannual', 'annual'] },
      { method: 'bill-me', frequencies: ['quarterly', 'semiannual', 'annual'] },
    ] });
  }
  const disability = nso.products.find(product => product.id === 'di-ltd')!;
  expect(resolveNormalizedResidency(nso.site, disability.id, 'member', { jurisdiction: 'US-IL' }).allowed).toBe(false);
  for (const [productKey, minimum, maximum, increment] of [
    ['li-term', 25000, 500000, 25000], ['li-50plus', 10000, 100000, 10000],
    ['li-10yr', 50000, 200000, 50000], ['li-20yr', 50000, 200000, 50000],
  ] as const) {
    const product = nso.products.find(item => item.id === productKey)!;
    const amounts = Array.from({ length: (maximum - minimum) / increment + 1 }, (_, i) => minimum + i * increment);
    expect(getCoverageAmountChoices(product, 'member')).toEqual(amounts);
    expect(getCoverageAmountChoices(product, 'spouse')).toEqual(amounts);
  }
  for (const [ageYears, expected] of [[17, true], [59, true], [60, true], [64, true], [65, false]] as const) {
    expect(evaluateEligibility(disability.requirements, 'member', { ageYears, workHoursPerWeek: 20 })).toBe(expected ? 'eligible' : 'ineligible');
    expect(resolveNormalizedBenefit(nso.site, disability.id, 'member', { ageYears, monthlyIncome: 6000 }).allowed).toBe(expected);
  }
  const benefit = resolveNormalizedBenefit(nso.site, disability.id, 'member', { ageYears: 64, monthlyIncome: 6000 });
  expect(benefit).toMatchObject({ minimum: 500, maximum: 3600, increment: 100, benefitPeriods: ['2-years', '5-years'] });
  expect(benefit.waitingPeriods?.map(period => period.key)).toEqual(['30-days', '60-days', '90-days']);
  for (const applicant of ['member', 'spouse']) {
    expect(resolveJourneyUnderwriting(nso.site, 'li-50plus', applicant, 60, 100000)).toMatchObject({ pathway: 'FUW', healthPage: 'health-tele' });
    expect(collectsBeneficiaries(nso.site, 'li-50plus', 'LI', applicant)).toBe(true);
  }
  const seniorElection = { coverageSelections: ['li-50plus'], productApplicants: { 'li-50plus': ['member', 'spouse'] }, coverageAmounts: { 'li-50plus:member': 100000, 'li-50plus:spouse': 100000 }, dependents: ['spouse'] };
  expect(getClientPageFields('profile', seniorElection).some(field => field.id.includes('physician'))).toBe(false);
  expect(resolveFlowGate('health-tele', { ...seniorElection, membership: 'yes', 'birth-date': '1966-01-01', 'spouse-birth-date': '1966-01-01', 'state-province': 'CA' }, nso.products)).toBe(true);
  expect(resolveJourneyUnderwriting(nso.site, 'li-add', 'member', 50, 100000)).toMatchObject({ pathway: 'NA', healthPage: null });
}, 60000);

it('lets an NSO member Life election support child Level Term across plans', () => {
  const nso = resolvePrototypeLibrary(publishedLibrary().data, 'nso', 'nso-child-prerequisite');
  for (const childProduct of ['li-10yr', 'li-20yr']) {
    expect(coverageRelationshipErrors(nso.products, { [childProduct]: ['child'], 'li-term': ['member'] })).toEqual([]);
    expect(coverageRelationshipErrors(nso.products, { [childProduct]: ['child', 'member'] })).toEqual([]);
    expect(coverageRelationshipErrors(nso.products, { [childProduct]: ['child'], 'li-term': ['spouse'] })).not.toEqual([]);
    expect(coverageRelationshipErrors(nso.products, { [childProduct]: ['child'], 'li-add': ['member'] })).not.toEqual([]);
    expect(coverageRelationshipErrors(nso.products, { [childProduct]: ['child'] }, [{ productKey: 'li-term', categoryId: 'LI', applicant: 'member', amount: 25000 }])).toEqual([]);
  }
}, 60000);

it('preserves CSEA provisional scope and payroll-funded products', () => {
  const csea = resolvePrototypeLibrary(publishedLibrary().data, 'csea', 'csea-workbook');
  installPrototypeLibrary(csea);
  window.history.replaceState(null, '', '/?site=csea');
  expect(csea.products.map(product => product.id).sort()).toEqual(['di-ltd', 'li-add']);
  const disability = csea.products.find(product => product.id === 'di-ltd')!;
  expect(disability).toMatchObject({ applicants: ['member'], gNumber: { primary: 'G-11628-0' }, planCode: { primary: '601' } });
  const spouseAccident = disability.riders?.find(rider => rider.id === 'csea.spouse-accident');
  expect(getCoverageAmountChoices({ coverageAmounts: spouseAccident?.coverageAmounts }, 'member')).toEqual([500, 1000]);
  for (const product of csea.products) {
    expect(product.applicants).toEqual(['member']);
    expect(resolveCoverageJourneyPolicy(csea.site, product.id)?.payment.collection).toBe('none');
    for (const jurisdiction of ['US-NY', 'US-NJ', 'US-VT', 'US-PA', 'US-CT']) expect(resolveNormalizedResidency(csea.site, product.id, 'member', { jurisdiction }).allowed).toBe(true);
    for (const jurisdiction of ['US-CA', 'CA-ON']) expect(resolveNormalizedResidency(csea.site, product.id, 'member', { jurisdiction }).allowed).toBe(false);
  }
  expect(csea.site.configuration.pages.find(page => page.key === 'payment')?.requirement).toBe('none');
  expect(csea.site.configuration.features.find(feature => feature.key === 'feature-online-payment')?.enabled).toBe(false);
  expect(resolveFlowGate('payment', { coverageSelections: ['di-ltd'], productApplicants: { 'di-ltd': ['member'] }, coverageAmounts: { 'di-ltd:member': 1500 } }, csea.products)).toBe(false);
  expect(collectsBeneficiaries(csea.site, 'li-add', 'AD', 'member')).toBe(true);
  expect(collectsBeneficiaries(csea.site, 'di-ltd', 'DI', 'member')).toBe(false);
}, 60000);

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
  for (const site of ['asce', 'ama', 'waepagi']) expect(resolvePrototypeLibrary(catalog.data, site, 'unchanged-financial-policy').site.configuration.financialQuestionnairePolicies).toEqual([]);
});

it('lets verified in-force NSO member Life qualify a child in the household evaluator', async () => {
  const nso = resolvePrototypeLibrary(publishedLibrary().data, 'nso', 'nso-verified-child-prerequisite');
  const now = () => Date.UTC(2026, 11, 2);
  const policy: VerifiedPolicy = {
    policyId: 'mock-nso-member-life', ownerReference: 'mock-nso-member', siteKey: 'nso', productKey: 'li-term', applicantKey: 'member',
    status: 'active', amount: 25000, permittedChanges: ['increase'], billing: { method: 'bank-account', frequency: 'monthly' },
    effectiveDate: '2026-01-01', expiresAt: Date.UTC(2030, 0, 1), riders: [],
  };
  const services = { policies: createMockPolicyVerificationService([policy], now), now };
  for (const productKey of ['li-10yr', 'li-20yr']) {
    const fixture = createCoverageJourneyFixture(nso.site, productKey, { applicantKey: 'child', mode: 'new' });
    const input = { ...fixture.input, amount: 5000, jurisdiction: 'US-CA' };
    const people = [{ personKey: 'nso-child', applicantKey: 'child' as const, inputs: [input], existingLifeAmount: 0 }];
    const accepted = await evaluateCoverageHousehold(nso.site, people, services, [policy]);
    expect(accepted, JSON.stringify(accepted.errors)).toMatchObject({ allowed: true });
    expect((await evaluateCoverageHousehold(nso.site, people, services)).allowed).toBe(false);
    const claimed = { ...input, eligibility: { ...input.eligibility, verifiedExistingPlans: [{ productKey: 'li-term', categoryKey: 'LI', applicantKey: 'member' }] } };
    expect((await evaluateCoverageHousehold(nso.site, [{ ...people[0], inputs: [claimed] }], services)).allowed).toBe(false);
  }
}, 60000);

it('projects the supplied WAEPA Membership note through the existing page-note slot', () => {
  const note = 'Note: Receipt of Accelerated Death Benefits may affect eligibility for Public Assistance Programs and may be taxable\nNOTICE FOR NEW YORK RESIDENTS, THE POLICY CONTAINS A WAR RESTRICTION';
  const projected = publishedLibrary();
  for (const data of [catalog.data, projected.data])
    expect(resolvePrototypeLibrary(data, 'waepa', 'membership-note').content.pages.membership?.infoNote).toBe(note);
  expect(resolvePrototypeLibrary(catalog.data, 'waepagi', 'membership-note').content.pages.membership?.infoNote).not.toBe(note);
});

it.each(['waepa', 'waepagi'])('shares %s question participation across Quote and Coverage', site => {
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
  const prototype = resolveCompiledPrototypeLibrary(publishedPrototype(), site, catalog.revision);
  const publicPrototype = resolveCompiledPrototypeLibrary(publishedPublicPrototype(), site, catalog.revision);
  const reconstructed = resolveCompiledPrototypeLibrary(library.data, site, library.revision);
  expect(prototype.site.siteKey).toBe(site);
  expect(prototype.pages.some(page => page.enabled)).toBe(true);
  if (products) expect(prototype.products.map(product => product.id).sort()).toEqual([...products].sort());
  expect(prototype.products.length).toBeGreaterThan(0);
  for (const product of prototype.products) for (const amount of product.coverageAmounts ?? [])
    if (amount.scope?.applicantType) expect(product.applicants).toContain(amount.scope.applicantType);
  expect(reconstructed.products).toEqual(prototype.products);
  expect(reconstructed.client).toEqual(publicPrototype.client);
  expect(reconstructed.content).toEqual(publicPrototype.content);
  expect(reconstructed.fieldSurfaces).toEqual(prototype.fieldSurfaces);
  const eligibilityOrder = ['zip-postal-code', 'state-province', 'birth-date'];
  const quoteOrder = prototype.fieldSurfaces.quoteInputs.mapping.fields.map(field => field.id).filter(key => eligibilityOrder.includes(key));
  expect(quoteOrder).toEqual(eligibilityOrder.filter(key => quoteOrder.includes(key)));
  expect(prototype.site.configuration.pages.find(page => page.key === 'eligibility')?.fields.filter(field => eligibilityOrder.includes(field.key)).map(field => field.key)).toEqual(eligibilityOrder);
  const membership = prototype.site.configuration.pages.find(page => page.key === 'membership')!;
  expect(membership.fields.find(field => field.key === 'email')).toMatchObject({ included: true, definition: { required: true } });
  expect(membership.fields.some(field => field.key === 'spouse-email' && field.included)).toBe(false);
  const contact = prototype.site.configuration.pages.find(page => page.key === 'contact')!;
  expect(contact.fields.some(field => field.key === 'email' && field.included)).toBe(false);
  if (prototype.products.some(product => product.applicants.includes('spouse'))) {
    expect(contact.fields.find(field => field.key === 'spouse-email')).toMatchObject({ included: true });
  }
  expect(prototype.pages.some(page => ['health-li', 'health-di', 'health-ci'].includes(page.id))).toBe(false);
  if (products) expect(prototype.site.configuration.pages.find(page => page.key === 'payment')?.requirement).toBe(site === 'amagi' ? 'none' : 'required');
  if (products) expect(prototype.client.tpaIntegration?.mode).toBe(site === 'ama' || site === 'amagi' ? 'coverage-verification' : 'membership-auto-approval');
});

it('keeps GI assignments independent from standard WAEPA and the global template', () => {
  const source = freshStartSource();
  expect(Object.keys(source.fields.sites).sort()).toEqual(['abe', 'ama', 'amagi', 'asce', 'avmalifetrust', 'avmalifetrustgrad', 'csea', 'isitrust', 'nso', 'waepa', 'waepagi']);
  const standard = resolvePrototypeLibrary(catalog.data, 'waepa', 'restored-sites');
  const gi = resolvePrototypeLibrary(catalog.data, 'waepagi', 'restored-sites');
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
    ['waepagi', 'li-group-term', 'member', 'beneficiary.note.replaces-prior'],
  ] as const) {
    const library = resolvePrototypeLibrary(publishedLibrary().data, site, 'beneficiary-note-workbook');
    expect(beneficiaryDesignationNote(library.site, product, applicant)).toBe(source.content[slot]);
    expect(beneficiaryDesignationNote(library.site, product, 'child')).toBeNull();
  }
  for (const [site, product, wording] of [
    ['amagi', 'li-term', 'under this insurance plan and I hereby revoke'],
    ['csea', 'li-add', 'with respect to this AD&D insurance coverage'],
  ] as const) {
    const library = resolvePrototypeLibrary(publishedLibrary().data, site, 'beneficiary-note-workbook');
    expect(beneficiaryDesignationNote(library.site, product, 'member')).toContain(wording);
  }
}, 60000);

it('applies the WAEPA GI workbook underwriting, residency, questions and payment', () => {
  const gi = resolvePrototypeLibrary(publishedLibrary().data, 'waepagi', 'waepagi-main');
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
  window.history.replaceState(null, '', '/membership?site=waepagi');
  installPrototypeLibrary(resolvePrototypeLibrary(catalog.data, 'waepagi', 'restored-membership'));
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
  const enrolled = Object.keys(freshStartSource().fields.sites).sort();
  expect(catalog.data.sites.map(site => site.key).sort()).toEqual(enrolled);
  expect(publishedLibrary().data.sites.map(site => site.key).sort()).toEqual(enrolled);
  expect(restored.data.sites.map(site => site.key).sort()).toEqual(enrolled);
  expect(resolvePrototypeLibrary(restored.data, 'asce', 'restored-enrollment').products).toEqual(resolvePrototypeLibrary(missing.data, 'asce', 'restored-enrollment').products);
  const scoped = projectLibraryCatalog(missing, ['ama']);
  expect(scoped.data.sites.map(site => site.key)).toEqual(['ama']);
  expect(templateSourceLibraries(scoped).map(library => library.site.siteKey)).toEqual(['ama']);
  expect(scoped.data.configurationDefinitions.some(row => row.key === 'shared.review-policy')).toBe(true);
  expect(projectLibraryCatalog(missing, []).data.sites).toEqual([]);
  expect(projectLibraryCatalog(missing, ['asce-default']).data.sites.map(site => site.key)).toEqual(['asce']);
  expect(templateSourceLibraries(missing).map(library => library.site.siteKey).sort()).toEqual(restored.data.sites.map(site => site.key).sort());
});
