import dayjs from 'dayjs';
import { afterEach, expect, it } from 'vitest';
import { journeyLibrary, journeySiteKeys, journeyFormValues } from '../migration/freshStartJourneyFixtures';
import { createCoverageJourneyFixture } from '../migration/coverageJourneyExceptionAcceptance';
import { installPrototypeLibrary } from './prototypeLibrary';
import { resolveApplicationCoverage, applicationUnderwriting } from './coverageRuntime';
import { resolveCoverageJourneyPolicy } from './coverageJourneyPolicy';
import { resolveJourneyUnderwriting, resolveQuestionParticipation } from './coverageJourney';
import { applicationUnderwritingContext } from './quickDecisionPolicy';
import { getClientPageFields } from '../config/clientFields/getClientPageFields';
import { resolveCoverageQuestionSections } from '../config/resolvers/resolveCoverageQuestionSections';
import { getPageSections } from '../config/pageSections/getPageSections';
import { resolveDependentCoverage } from './dependentPolicy';
import { validateNormalizedLifeAggregate } from './normalizedCoverageAmounts';
import { prototypeRateDisplay } from '../app/usePrototypeRates';
import { getQuoteQuestionFieldIds } from '../config/fields/homeQuoteFields';
import { resolveRatePresentation } from './ratePresentation';
import { productRateInputPolicy, collectRateInputs } from './rateInputPolicy';
import { allowedPaymentFrequencies } from './paymentPolicy';
import { isBenefitPolicy } from './benefitPolicy';

afterEach(() => { installPrototypeLibrary(null); sessionStorage.clear(); window.history.replaceState(null, '', '/'); });

it('requires the same-plan member election for Graduate child Life and preserves the Hospital Indemnity rule', () => {
  const { site } = journeyLibrary('avmalifetrustgrad');
  for (const product of ['li-group-term', 'li-10yr', 'li-20yr']) {
    const facts = { amount: 5000, selectedProductKeys: [product] };
    expect(resolveDependentCoverage(site, product, 'child', { ...facts, selectedApplicants: ['spouse'] }).errors)
      .toContain('Required primary coverage is absent');
    expect(resolveDependentCoverage(site, product, 'child', { ...facts, selectedApplicants: ['member'] }).allowed)
      .toBe(true);
  }
  expect(resolveDependentCoverage(site, 'sh-hospital-income', 'child', { amount: 100, selectedApplicants: ['spouse'] }).allowed)
    .toBe(true);
  expect(validateNormalizedLifeAggregate(site, 'child', [{ productKey: 'li-group-term', amount: 5000 }]))
    .toMatchObject({ status: 'resolved', allowed: true });
  expect(validateNormalizedLifeAggregate(site, 'child', [{ productKey: 'unassigned-product', amount: 5000 }]))
    .toMatchObject({ status: 'unresolved', allowed: false });
  expect(validateNormalizedLifeAggregate(site, 'spouse', [{ productKey: 'li-group-term', amount: 50000 }]))
    .toMatchObject({ status: 'needs-information', allowed: false });
  const invalid = structuredClone(site);
  const policy = invalid.configuration.lifeAggregates[0].value as { groups: Array<{ productKeys: string[] }> };
  policy.groups[0].productKeys.push('unassigned-product');
  expect(validateNormalizedLifeAggregate(invalid, 'child', [{ productKey: 'li-group-term', amount: 5000 }], 0))
    .toMatchObject({ status: 'unresolved', allowed: false });
});

// These are configuration/adapter parity checks, not repeated global validation
// scenarios. Each enrolled product/applicant/class must project the same contract.
it.each(journeySiteKeys)('%s preserves effective applicant, amount and underwriting choices in the browser adapter', key => {
  const library = journeyLibrary(key); installPrototypeLibrary(library);
  for (const product of library.products) {
    const policy = resolveCoverageJourneyPolicy(library.site, product.id)!;
    const storedBenefit = library.site.configuration.products.find(row => row.productKey === product.id)?.benefitPolicies[0]?.value;
    const classes = isBenefitPolicy(storedBenefit) ? storedBenefit.applicants : [];
    const cases = new Map(policy.mappings.filter(m => m.when.mode === 'new').flatMap(({ when }) => {
      const applicantClasses = when.applicantClass ? [when.applicantClass] : classes.filter(row => row.applicantKey === when.applicantKey).map(row => row.applicantClass);
      return (applicantClasses.length ? applicantClasses : [undefined]).map(applicantClass =>
        [`${when.applicantKey}/${applicantClass ?? ''}`, { ...when, applicantClass }] as const);
    }));
    for (const dimensions of cases.values()) {
      const { input, supportingElections } = createCoverageJourneyFixture(library.site, product.id, dimensions);
      const primary = dimensions.applicantKey !== 'member' ? createCoverageJourneyFixture(library.site, product.id, policy.mappings.find(m => m.when.mode === 'new' && m.when.applicantKey === 'member')!.when).input : undefined;
      const values = journeyFormValues(library, [...supportingElections, ...(primary ? [primary] : []), input]);
      const applicant = dimensions.applicantKey as 'member' | 'spouse' | 'child';
      const context = `${key}/${product.id}/${applicant}/${input.applicantClass ?? ''}`;
      const result = resolveApplicationCoverage(product, applicant, values, library.products);
      expect(result.selectable, `${context}: ${result.messages.join('; ')}`).toBe(true);
      if (product.benefitAmountElection === false) expect(result.amounts, context).toEqual([]);
      else expect(result.amounts, context).toContain(input.amount);
      const expected = resolveJourneyUnderwriting(library.site, product.id, applicant, input.eligibility.ageYears, input.amount, input.applicantClass, input.associationKey, applicationUnderwritingContext(library.site, product.id, applicant, values));
      expect(applicationUnderwriting(product, applicant, values).underwritingType, context).toBe(expected.pathway);
    }
  }
});

it('collects OO financial participation through the global Coverage question section', () => {
  const library = journeyLibrary('ama'); installPrototypeLibrary(library);
  const product = library.products.find(p => p.categoryId === 'OO')!;
  const mapping = resolveCoverageJourneyPolicy(library.site, product.id)!.mappings.find(m => m.when.mode === 'new')!;
  const { input } = createCoverageJourneyFixture(library.site, product.id, mapping.when);
  const values = journeyFormValues(library, [input]);
  for (const key of Object.keys(values).filter(key => key.startsWith('prototype-fact:'))) delete values[key];
  const sections = resolveCoverageQuestionSections({ sections: getPageSections('coverage'), selectedCategories: ['OO'], coverageQuestions: library.client.coverageQuestions });
  const visible = sections.flatMap(section => section.fieldIds);
  for (const field of ['monthly-business-expenses', 'business-expense-responsibility']) {
    expect(visible).toContain(field);
    expect(getClientPageFields('coverage', values).some(row => row.id === field)).toBe(true);
  }
  const result = resolveApplicationCoverage(product, 'member', values, library.products);
  expect(result.selectable, result.messages.join('; ')).toBe(true);
  expect(resolveQuestionParticipation(library.site, product.id, 'member', 'new', { ...input.answers, 'monthly-business-expenses': '' }, input.attestations).allowed).toBe(false);
});
it("rejects impossible dates and uses the recorded calendar-age convention", async () => {
  const { applicationApplicantFacts } = await import("../utils/applicantFacts");
  const today = dayjs("2026-02-28");
  expect(applicationApplicantFacts({ "birth-date": "2000-02-30" }, "member", today).ageYears).toBeUndefined();
  expect(applicationApplicantFacts({ "birth-date": "2000-02-29" }, "member", today).ageYears).toBe(25);
  expect(applicationApplicantFacts({ "birth-date": "2000-02-29" }, "member", dayjs("2026-03-01")).ageYears).toBe(26);
});

it.each(journeySiteKeys)('%s displays dummy rates only on its configured surfaces', site => {
  const library = journeyLibrary(site);
  for (const product of library.products) {
    const context = `${site}/${product.id}`;
    const presentation = resolveRatePresentation(library.site, product.id);
    for (const [surface, enabled] of [['quote-tool', presentation.quoteToolEnabled], ['coverage', presentation.coverageQuoteEnabled]] as const) {
      for (const applicant of product.applicants) {
        const request = { productKey: product.id, applicant, amount: 10000 };
        const monthly = prototypeRateDisplay(library, request, {}, 'monthly', surface);
        const annual = prototypeRateDisplay(library, request, {}, 'annual', surface);
        if (enabled) {
          expect(monthly.status, context).toBe('available');
          expect(annual.status, context).toBe('available');
          if (monthly.status === 'available' && annual.status === 'available') {
            expect(monthly.amount, context).toBeGreaterThan(0);
            expect(annual.amount, context).toBeCloseTo(monthly.amount * 12);
            expect(prototypeRateDisplay(library, request, { gender: 'male', smoker: 'yes', 'tobacco-last-used': '2026-01-01' }, 'monthly', surface)).toEqual(monthly);
          }
        } else {
          expect(monthly.status, context).toBe(presentation.referenceTable ? 'reference-table' : 'hidden');
        }
      }
    }
  }
});

it.each(journeySiteKeys)('%s seeds a payment method only for products with a documented default', site => {
  const library = journeyLibrary(site);
  for (const product of library.products) {
    const policy = resolveCoverageJourneyPolicy(library.site, product.id)!.payment;
    const approvedBillMe = site === 'avmalifetrust' || site === 'avmalifetrustgrad' && ['li-10yr', 'li-20yr'].includes(product.id);
    expect(policy.defaultMethod, `${site}/${product.id}`).toBe(site === 'asce' ? 'bank-account' : approvedBillMe ? 'bill-me' : null);
    if (['isitrust', 'waepa', 'waepa-gi'].includes(site)) {
      expect(policy.defaultFrequency).toBe('monthly');
      expect(policy.frequencyLocked).toBe(true);
      expect(allowedPaymentFrequencies(policy, undefined)).toEqual(['monthly']);
    }
  }
});

it.each([
  ['di-ltd-plus', 'DI', 12],
  ['oo-professional', 'OO', 24],
  ['sh-critical-illness', 'SH', 12],
] as const)('keeps the AVMA %s lookback in the Library without adding an estimate question', (productId, category, months) => {
  const library = journeyLibrary('avmalifetrust');
  window.history.replaceState(null, '', '/?site=avmalifetrust');
  installPrototypeLibrary(library);
  const quoteIds = getQuoteQuestionFieldIds(library.client, [category], library);
  const coverageFields = resolveCoverageQuestionSections({ sections: getPageSections('coverage'), selectedCategories: [category], coverageQuestions: library.client.coverageQuestions }, library);
  expect(quoteIds).not.toContain('tobacco-last-used');
  expect(coverageFields.flatMap(section => section.fieldIds)).not.toContain('tobacco-last-used');
  const policy = productRateInputPolicy(library.site, productId)!;
  expect(policy.tobaccoLookback?.months).toBe(months);
  const today = dayjs('2026-12-01');
  const facts = { applicant: 'member', jurisdiction: 'IL', tobacco: 'yes' };
  const lastUse = (monthsAgo: number) => today.subtract(monthsAgo, 'month').format('YYYY-MM-DD');
  expect(collectRateInputs(policy, { ...facts, tobaccoLastUsed: lastUse(months - 1) }, today.valueOf()).inputs.tobacco).toBe('yes');
  expect(collectRateInputs(policy, { ...facts, tobaccoLastUsed: lastUse(months) }, today.valueOf()).inputs.tobacco).toBe('no');
});

it("uses the stored WAEPA infant benefit schedule for an actual child collection", () => {
  const library = journeyLibrary("waepa"); installPrototypeLibrary(library);
  const product = library.products.find(p => p.id === "li-group-term")!;
  const values = { dependents: ["spouse", "child"], "birth-date": "1990-01-01", "state-province": "VA", "prototype-fact:li-group-term:member:activeMilitary": "no", coverageSelections: [product.id], productApplicants: { [product.id]: ["member", "child"] }, coverageAmounts: { [`${product.id}:member`]: 100000, [`${product.id}:child`]: 1000 }, children: [{ "child-birth-date": dayjs().subtract(90, "day").format("YYYY-MM-DD"), "child-full-time-student": "no", "child-gender": "male" }] };
  const result = resolveApplicationCoverage(product, "child", values, library.products);
  expect(result.selectable, result.messages.join("; ")).toBe(true);
  expect(result.amounts).toEqual([1000]);
  const spousePrimary = { ...values, productApplicants: { [product.id]: ["spouse", "child"] }, coverageAmounts: { [`${product.id}:spouse`]: 100000, [`${product.id}:child`]: 1000 } };
  const spouseResult = resolveApplicationCoverage(product, "child", spousePrimary, library.products);
  expect(spouseResult.selectable, spouseResult.messages.join("; ")).toBe(true);
  expect(spouseResult.amounts).toEqual([1000]);
  const mixedChildren = { ...values, children: [...values.children, { ...values.children[0], "child-birth-date": dayjs().subtract(5, "year").format("YYYY-MM-DD") }] };
  expect(resolveApplicationCoverage(product, "child", mixedChildren, library.products))
    .toMatchObject({ selectable: true, amounts: [10000] });
});
