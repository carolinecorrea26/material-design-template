import { describe, expect, it } from 'vitest';
import { freshStartLibraryData } from '../domain/freshStartLibraryData';
import { isSelectionPolicy, reconcileCoverageSelection, type SelectionPolicy } from '../domain/coverageSelectionPolicy';
import { isCoverageJourneyPolicy, resolveCoverageJourneyPolicy, resolveSubmissionMapping, reconcileDependentElections } from '../domain/coverageJourneyPolicy';
import { applicantAge, evaluateCoverageJourney, resolveQuestionParticipation, resolveScheduledChildren, resolveJourneyUnderwriting, type CoverageJourneyInput } from '../domain/coverageJourney';
import { createMockPolicyVerificationService, type VerifiedPolicy } from '../domain/policyVerification';
import { resolveNormalizedResidency } from '../domain/residencyPolicy';
import { effectiveHealthFollowUps } from '../config/fields/healthPageFields';
import { createCoverageJourneyFixture } from './coverageJourneyExceptionAcceptance';
import { journeySite as site, journeySiteKeys, journeyCatalog, journeyAssignment, journeyLibrary, journeyFormValues, riderOnlyJourneySite, syntheticJourneySource } from './freshStartJourneyFixtures';
import { restrictCoverageProducts } from '../config/client/coverageProductScope';
import { installPrototypeLibrary } from '../domain/prototypeLibrary';
import { applicationUnderwriting, resolveApplicationCoverage, validateApplicationCoverages } from '../domain/coverageRuntime';
import { getEntryScopedCoverages } from '../config/client/getActiveClientCoverages';
import { resolvePageParticipation } from '../config/flowGates';
import { resolveEffectiveEligibility } from '../domain/effectiveSite';
import { resolveDependentCoverage } from '../domain/dependentPolicy';
import { configuredHealthQuestionnaire } from '../domain/configuredHealthQuestionnaire';

const now = () => Date.parse('2026-10-02T12:00:00Z');
const policyFixture = (siteKey: string): VerifiedPolicy => ({ policyId: 'mock-existing-1', ownerReference: 'mock-owner', siteKey, productKey: 'li-term', applicantKey: 'member', status: 'active', amount: 100000, riders: [], permittedChanges: ['increase', 'rider-only'], billing: { method: 'bank-account', frequency: 'monthly' }, effectiveDate: '2026-10-02', expiresAt: now() + 300000 });

describe('fresh-start effective journey acceptance', () => {
  it('restores the MCR child Life and Hospital Indemnity eligibility and limits for standard AVMA', () => {
    const library = journeyLibrary('avmalifetrust');
    const { site } = library;
    const hospital = library.products.find(product => product.id === 'sh-hospital-income')!;
    expect(hospital).toMatchObject({
      name: 'Hospital Indemnity Insurance', groupPolicySitus: 'IL',
      productWarning: { presentation: 'required-disclosure', message: expect.stringContaining('NOT A SUBSTITUTE FOR MAJOR MEDICAL COVERAGE') },
    });
    expect(library.fieldCollections.children.mapping.fieldToKey).toMatchObject({
      'child-honorably-discharged-service-member': 'child-honorably-discharged-service-member',
    });
    expect(library.fieldCollections.children.mapping.fieldToKey).not.toHaveProperty('child-unmarried');
    expect(library.products.find(product => product.id === 'di-ltd')?.riders).toEqual([
      expect.objectContaining({ id: 'fpo', applicants: ['member'] }),
      expect.objectContaining({ id: 'cola', applicants: ['member'] }),
    ]);
    const child = (product: string, ageYears: number, ageDays: number, honorablyDischargedServiceMember = false) =>
      resolveEffectiveEligibility(site, product, 'child', { ageYears, ageDays, honorablyDischargedServiceMember });
    expect(child('li-10yr', 0, 13).eligible).toBe(false);
    expect(child('li-10yr', 0, 14).eligible).toBe(true);
    expect(child('li-10yr', 23, 23 * 365).eligible).toBe(false);
    expect(child(hospital.id, 26, 26 * 365).eligible).toBe(false);
    expect(child(hospital.id, 29, 29 * 365, true).eligible).toBe(true);
    expect(child(hospital.id, 30, 30 * 365, true).eligible).toBe(false);
    const facts = { coveredApplicants: ['spouse'], baseAmounts: { member: 250, spouse: 150 } };
    expect(resolveDependentCoverage(site, hospital.id, 'child', { ...facts, amount: 150 })).toMatchObject({ allowed: true, maximum: 150 });
    expect(resolveDependentCoverage(site, hospital.id, 'child', { ...facts, amount: 200 })).toMatchObject({ allowed: false, maximum: 150 });
    expect(resolveJourneyUnderwriting(site, hospital.id, 'member', 30, 150)).toMatchObject({ pathway: 'GI', healthPage: null });
  });

  it.each(['li-group-term', 'li-10yr', 'li-20yr'])('requires the member on the same standard AVMA %s plan for child coverage', async productKey => {
    const library = journeyLibrary('avmalifetrust');
    const { site } = library;
    const product = library.products.find(candidate => candidate.id === productKey)!;
    const { input: child, policies } = createCoverageJourneyFixture(site, productKey, { applicantKey: 'child', mode: 'new' });
    const { input: member } = createCoverageJourneyFixture(site, productKey, { applicantKey: 'member', mode: 'new' });
    const { input: spouse } = createCoverageJourneyFixture(site, productKey, { applicantKey: 'spouse', mode: 'new' });
    const otherPlan = productKey === 'li-group-term' ? 'li-10yr' : 'li-group-term';
    const { input: memberOnOtherPlan } = createCoverageJourneyFixture(site, otherPlan, { applicantKey: 'member', mode: 'new' });
    const prerequisiteError = 'Required primary coverage is absent';

    installPrototypeLibrary(library);
    try {
      const resolveChild = (adults: CoverageJourneyInput[]) => resolveApplicationCoverage(product, 'child', journeyFormValues(library, [...adults, child]), library.products);
      expect(resolveChild([member]).selectable).toBe(true);
      for (const adults of [[], [spouse], [memberOnOtherPlan]]) {
        const decision = resolveChild(adults);
        expect(decision.selectable).toBe(false);
        expect(decision.messages).toContain(prerequisiteError);
      }
    } finally {
      installPrototypeLibrary(null);
    }

    const answerKey = `existing-primary-coverage:avmalifetrust:${productKey}:child`;
    const dependent = { ...child.dependent, selectedApplicants: [] };
    const childOnly = { ...child, dependent: { ...dependent, coveredApplicants: [] } };
    const confirmed = { ...child.answers, [answerKey]: 'yes' };
    const affirmed = await evaluateCoverageJourney(site, { ...childOnly, answers: confirmed }, { policies });
    expect(affirmed.allowed).toBe(productKey === 'li-group-term');
    if (productKey === 'li-group-term') {
      expect(affirmed.submission?.questions).toHaveProperty(answerKey, 'yes');
      for (const answers of [child.answers, { ...child.answers, [answerKey]: 'no' }, { ...child.answers, ['existing-primary-coverage:avmalifetrust:li-10yr:child']: 'yes' }]) {
        expect((await evaluateCoverageJourney(site, { ...childOnly, answers }, { policies })).allowed).toBe(false);
      }
      const alreadyCovered = await evaluateCoverageJourney(site, { ...child, answers: confirmed }, { policies });
      expect(alreadyCovered.submission?.questions).not.toHaveProperty(answerKey);
    }
    expect(await evaluateCoverageJourney(site, { ...child, dependent }, { policies })).toMatchObject({ allowed: true });
    expect(await evaluateCoverageJourney(site, { ...child, dependent: { ...dependent, coveredApplicants: ['spouse'] } }, { policies }))
      .toMatchObject({ allowed: false, errors: expect.arrayContaining([prerequisiteError]) });
  });

  it('uses Simplified Issue for standard AVMA 45+ Term Life without assigning an unverified online form', () => {
    const library = journeyLibrary('avmalifetrust');
    const product = library.products.find(row => row.id === 'li-50plus')!;
    installPrototypeLibrary(library);
    try {
      for (const applicantKey of ['member', 'spouse'] as const) {
        const { input } = createCoverageJourneyFixture(library.site, product.id, { applicantKey, mode: 'new' });
        const values = journeyFormValues(library, [input]);
        expect(applicationUnderwriting(product, applicantKey, values)).toMatchObject({ underwritingType: 'SI', healthPage: null });
        expect(resolvePageParticipation('health-si', values, { coverages: library.products })).toBe(false);
        expect(resolvePageParticipation('health-tele', values, { coverages: library.products })).toBe(false);
        expect(resolveJourneyUnderwriting(library.site, product.id, applicantKey, input.eligibility.ageYears, input.amount)).toMatchObject({ pathway: 'SI', healthPage: null });
      }
    } finally {
      installPrototypeLibrary(null);
    }
  });

  it('uses the NSO Senior Term TELE form for each adult without adding child questions', async () => {
    const library = journeyLibrary('nso');
    const product = library.products.find(product => product.id === 'li-50plus')!;
    expect(product).toMatchObject({ name: 'Senior Term Life Insurance', groupPolicySitus: 'AL' });
    installPrototypeLibrary(library);
    try {
      for (const applicantKey of ['member', 'spouse'] as const) {
        const { input, policies } = createCoverageJourneyFixture(library.site, product.id, { applicantKey, mode: 'new' });
        const firstQuestion = `health-source-tele-weight-change-${applicantKey}`;
        const values = journeyFormValues(library, [input]);
        expect(applicationUnderwriting(product, applicantKey, values)).toMatchObject({ underwritingType: 'FUW', healthPage: 'health-tele' });
        expect(resolvePageParticipation('health-tele', values, { coverages: library.products })).toBe(true);
        const result = await evaluateCoverageJourney(library.site, { ...input, answers: { ...input.answers, dependents: values.dependents } }, { policies });
        const tobaccoKey = applicantKey === 'member' ? 'smoker' : 'spouse-smoker';
        expect(result).toMatchObject({
          allowed: true, questions: { activeFields: expect.arrayContaining([firstQuestion, tobaccoKey]) },
        });
        expect(result.questions?.activeFields).not.toContain(`health-source-tele-nicotine-${applicantKey}`);
        expect((await evaluateCoverageJourney(library.site, { ...input, answers: { ...input.answers, [firstQuestion]: undefined } }, { policies })).missingFacts).toContain(firstQuestion);
      }
      const { input } = createCoverageJourneyFixture(library.site, 'di-ltd', { applicantKey: 'member', mode: 'new' });
      expect(configuredHealthQuestionnaire(library.site, 'health-tele', 'member', journeyFormValues(library, [input])).status).toBe('unassigned');
    } finally {
      installPrototypeLibrary(null);
    }
  });

  it('applies the source COLA issue ages only on the assigned AVMA and ISI LTD plans', () => {
    for (const [siteKey, lastAge] of [['avmalifetrust', 65], ['isitrust', 59]] as const) {
      const product = site(siteKey).configuration.products.find(product => product.productKey === 'di-ltd')!;
      const policy = product.selectionPolicies[0].value as SelectionPolicy;
      const key = 'rider.di.r4a';
      const election = { riders: [key], riderAmounts: {} };
      const facts = { mode: 'new' as const, applicantKey: 'member', baseAmount: 1000 };
      expect(reconcileCoverageSelection(policy, { ...facts, ageYears: lastAge }, election).election.riders).toContain(key);
      expect(reconcileCoverageSelection(policy, { ...facts, ageYears: lastAge + 1 }, election).election.riders).not.toContain(key);
      expect(reconcileCoverageSelection(policy, { ...facts, applicantKey: 'spouse', ageYears: 35 }, election).election.riders).not.toContain(key);
    }
  });

  it('requires a new Graduate member LTD election for the Basic Protection Package in both Coverage and the application journey', async () => {
    const library = journeyLibrary('avmalifetrustgrad');
    const { site } = library;
    const packageProduct = library.products.find(product => product.id === 'di-basic-protection')!;
    const { input, policies, supportingElections: [ltd] } = createCoverageJourneyFixture(site, packageProduct.id, { applicantKey: 'member', mode: 'new' });
    expect(ltd).toMatchObject({ productKey: 'di-ltd', applicantKey: 'member', amount: 1000 });
    const existing = { 'di-ltd': { member: 2500 } };
    const message = 'Apply for at least $1,000 per month in Long-Term Disability to select this package.';
    for (const rejected of [[], [{ ...ltd, productKey: 'di-short-term' }], [{ ...ltd, mode: 'increase' as const }], [{ ...ltd, amount: 999 }]]) {
      const result = await evaluateCoverageJourney(site, input, { policies, portfolio: [input, ...rejected], verifiedPrimaryAmounts: existing });
      expect(result.errors).toContain(message);
    }
    const result = await evaluateCoverageJourney(site, input, { policies, portfolio: [ltd, input] });
    expect(result).toMatchObject({
      allowed: true, questions: { healthPage: null, activeFields: [] }, skipPayment: true, skipBeneficiary: false,
      submission: { productKey: packageProduct.id, amount: 0, identifiers: { gNumber: { portalDummy: 'G-14884-8' } } },
    });

    installPrototypeLibrary(library);
    try {
      for (const rejected of [[], [{ ...ltd, productKey: 'di-short-term' }], [{ ...ltd, amount: 999 }]]) {
        const values = { ...journeyFormValues(library, [input, ...rejected]), 'existing-disability-monthly-benefit': '2500' };
        expect(resolveApplicationCoverage(packageProduct, 'member', values, library.products).prerequisiteError).toBe(message);
      }
      const values = journeyFormValues(library, [ltd, input]);
      expect(resolveApplicationCoverage(packageProduct, 'member', values, library.products)).toMatchObject({
        selectable: true, amounts: [], prerequisiteError: undefined,
      });
    } finally {
      installPrototypeLibrary(null);
    }
  });
  it('offers Graduate member LTD on a package-only link and honors explicit applicant restrictions', () => {
    const library = journeyLibrary('avmalifetrustgrad');
    const original = window.location.href;
    const offering = (query: string) => {
      window.history.replaceState(null, '', `/coverage?site=avmalifetrustgrad&${query}`);
      return getEntryScopedCoverages(library).map(({ id, applicants }) => ({ id, applicants })).sort((a, b) => a.id.localeCompare(b.id));
    };
    try {
      expect(offering('category=di&prods=G-14884-8')).toEqual([
        { id: 'di-basic-protection', applicants: ['member'] },
        { id: 'di-ltd', applicants: ['member'] },
      ]);
      expect(offering('category=di&prods=G-14884-8&applicant=member,spouse').find(row => row.id === 'di-ltd')?.applicants).toEqual(['member']);
      expect(offering('category=li&prods=G-14884-8')).toEqual([]);
      expect(offering('category=di&prods=G-14884-8,G-14884-00').find(row => row.id === 'di-ltd')?.applicants).toEqual(['member', 'spouse']);
      expect(offering('category=di&prods=G-14884-8,G-14884-00&applicant=member').find(row => row.id === 'di-ltd')?.applicants).toEqual(['member']);
      expect(offering('category=di&prods=G-14884-00').map(row => row.id)).toEqual(['di-ltd']);
    } finally {
      window.history.replaceState(null, '', original);
      sessionStorage.clear();
    }
  });

  it('enforces Graduate guaranteed-acceptance and full-underwriting LTD and FPO limits across the journey', async () => {
    const library = journeyLibrary('avmalifetrustgrad');
    const { input, policies } = createCoverageJourneyFixture(library.site, 'di-ltd', { applicantKey: 'member', mode: 'new' });
    const riderKey = 'rider.avmalifetrustgrad.r32a';
    const product = library.products.find(product => product.id === 'di-ltd')!;
    const cases = [
      { ltd: 3500, fpo: 2000, allowed: true },
      { ltd: 5400, fpo: 100, allowed: true },
      { ltd: 5500, fpo: 0, allowed: true },
      { ltd: 1000, fpo: 1000, allowed: true },
      { ltd: 3400, fpo: 2100, allowed: true, fuw: true },
      { ltd: 3600, fpo: 2000, allowed: true, fuw: true },
      { ltd: 5500, fpo: 100, allowed: false },
      { ltd: 5500, fpo: 500, allowed: true, fuw: true },
      { ltd: 1000, fpo: 1100, allowed: false },
      { ltd: 3500, fpo: 1550, allowed: false },
      { ltd: 5600, fpo: 0, allowed: true, fuw: true },
      { ltd: 12500, fpo: 0, income: 25000, allowed: true, fuw: true },
      { ltd: 12500, fpo: 500, income: 25000, allowed: false },
      { ltd: 6300, fpo: 6200, income: 25000, allowed: true, fuw: true },
      { ltd: 6400, fpo: 6200, income: 25000, allowed: false },
      { ltd: 9000, fpo: 0, income: 25000, ageYears: 50, allowed: true, fuw: true },
      { ltd: 9100, fpo: 0, income: 25000, ageYears: 50, allowed: false },
      { ltd: 6000, fpo: 0, income: 25000, ageYears: 55, allowed: true, fuw: true },
      { ltd: 6100, fpo: 0, income: 25000, ageYears: 55, allowed: false },
      { ltd: 3500, fpo: 100, ageYears: 50, allowed: false },
      { ltd: 3400, fpo: 2100, hours: 19, allowed: false },
      { ltd: 3500, fpo: 2000, hours: 19, allowed: true },
      { ltd: 5500, fpo: 0, hours: 19, allowed: false },
      { ltd: 5500, fpo: 0, income: 9000, allowed: false },
      { ltd: 5500, fpo: 0, income: 9000, benefitIncome: 10000, allowed: false },
    ];
    installPrototypeLibrary(library);
    try {
      for (const { ltd, fpo, hours = 20, income = 10000, benefitIncome = income, ageYears = 35, allowed, fuw = false } of cases) {
        const current = {
          ...input, amount: ltd,
          eligibility: { ...input.eligibility, workHoursPerWeek: hours, averageMonthlyIncome: income, ageYears },
          benefit: { ...input.benefit, monthlyIncome: benefitIncome },
          election: { riders: fpo ? [riderKey] : [], riderAmounts: fpo ? { [riderKey]: fpo } : {} },
        };
        const context = `LTD ${ltd}, FPO ${fpo}, hours ${hours}, income ${income}, benefit income ${benefitIncome}, age ${ageYears}`;
        const result = await evaluateCoverageJourney(library.site, current, { policies });
        expect(result.allowed, context).toBe(allowed);
        const pathway = fuw ? 'FUW' : 'GI';
        const healthPage = fuw ? 'health-tele' : null;
        if (allowed) {
          expect(result).toMatchObject({
            underwriting: { pathway, healthPage }, questions: { healthPage },
            submission: { amount: ltd, underwritingPathway: pathway, riders: fpo ? [{ key: riderKey, code: 'R32a', amount: fpo }] : [] },
          });
        } else expect(result.submission, context).toBeNull();
        const values = journeyFormValues(library, [current]);
        if (fpo) {
          values.coverageRiders = { 'di-ltd:fpo:member': true };
          values.coverageRiderAmounts = { 'di-ltd:fpo:member': fpo };
        }
        expect(validateApplicationCoverages(library.products, values) === undefined, context).toBe(allowed);
        if (allowed) {
          expect(applicationUnderwriting(product, 'member', values)).toMatchObject({ underwritingType: pathway, healthPage });
          expect(resolvePageParticipation('health-tele', values, { coverages: library.products }), context).toBe(fuw);
        }
      }
    } finally {
      installPrototypeLibrary(null);
    }
  });

  it('resolves enabled applicants, modes and submission identifiers for every enrolled Site', () => {
    for (const key of journeySiteKeys) {
      const s = site(key);
      for (const product of s.configuration.products) {
        const p = resolveCoverageJourneyPolicy(s, product.productKey)!;
        expect(isCoverageJourneyPolicy(p), `${key}/${product.productKey}`).toBe(true);
        expect(product.journeyPolicies).toHaveLength(1);
        expect(product.journeyPolicies[0].provenance.length).toBeGreaterThan(0);
        const selection = product.selectionPolicies[0].value as SelectionPolicy;
        expect(isSelectionPolicy(selection)).toBe(true);
        for (const applicant of s.products.find(x => x.productKey === product.productKey)!.applicants) {
          expect(applicant.constraints, `${key}/${product.productKey}/${applicant.applicantKey}`).not.toBeNull();
          expect(applicant.constraints?.value.maximumAgeYears).not.toBeNull();
          for (const mode of selection.modes.filter(m => m !== 'rider-only' || selection.riderOnlyApplicants.includes(applicant.applicantKey))) {
            expect(p.mappings.some(m => m.when.applicantKey === applicant.applicantKey && m.when.mode === mode), `${key}/${product.productKey}/${applicant.applicantKey}/${mode}`).toBe(true);
            expect(p.questions.filter(q => q.applicantKey === applicant.applicantKey && q.modes.includes(mode))).toHaveLength(p.questions.length ? 1 : 0);
            if (!p.questions.length) expect(p).toMatchObject({ defaultUnderwritingPathway: 'GI', healthPageByUnderwriting: { GI: null } });
          }
        }
        for (const mapping of p.mappings) {
          expect(resolveSubmissionMapping(p, mapping.when)).toMatchObject({ status: 'resolved', mapping });
          for (const value of Object.values(mapping.identifiers)) for (const role of ['display', 'rating', 'issue', 'xml', 'pdf'] as const) expect(value[role]).toBeTruthy();
          const context = `${key}/${product.productKey}/${mapping.when.applicantKey}/${mapping.when.mode}`;
          for (const rider of selection.riders.filter(rider => rider.applicants.includes(mapping.when.applicantKey))) {
            expect(mapping.riderCodes[rider.key], context).toBeTruthy();
          }
          expect(selection.riders.map(rider => rider.key), context).toEqual(expect.arrayContaining(Object.keys(mapping.riderCodes)));
        }
        expect(resolveNormalizedResidency(s, product.productKey, p.applicants[0], {}).status).toBe('needs-information');
      }
    }
  });
  it('retains confirmed ASCE and WAEPA standalone-rider exclusions', async () => {
    for (const [key, productKey] of [['asce', 'li-term'], ['waepa', 'li-group-term']]) {
      const s = site(key), p = s.configuration.products.find(p => p.productKey === productKey)!;
      expect(p.selectionPolicies[0].value).toMatchObject({ riderOnlyApplicants: [] });
      expect((p.selectionPolicies[0].value as SelectionPolicy).modes).not.toContain('rider-only');
      const { input, policies } = createCoverageJourneyFixture(s, productKey, { applicantKey: 'member', mode: 'new' });
      expect(await evaluateCoverageJourney(s, { ...input, mode: 'rider-only', amount: 0 }, { policies })).toMatchObject({ allowed: false, submission: null });
    }
  });
  it('resolves a Site-assigned membership G-number from application answers after a product-only match', async () => {
    const source = syntheticJourneySource();
    const policy = journeyAssignment(source, 'example', 'li-term');
    const standard = policy.mappings.find(mapping => mapping.when.mode === 'new' && mapping.when.applicantKey === 'member')!;
    const associate = structuredClone(standard);
    associate.when.membershipType = 'associate';
    associate.identifiers.gNumber.display = 'G-90000-2';
    associate.identifiers.gNumber.issue = 'G-90000-1';
    policy.mappings.push(associate);
    const library = journeyLibrary('example', source);
    expect(restrictCoverageProducts(library.products, 'G-90000-2', library.site).map(product => product.id)).toEqual(['li-term']);
    const { input, policies } = createCoverageJourneyFixture(library.site, 'li-term', associate.when);
    expect(input.eligibility.membershipType).toBe('associate');
    for (const [membershipType, issue] of [['associate', 'G-90000-1'], ['regular', standard.identifiers.gNumber.issue]]) {
      const result = await evaluateCoverageJourney(library.site, { ...input, eligibility: { ...input.eligibility, membershipType } }, { policies });
      expect(result, JSON.stringify(result)).toMatchObject({ allowed: true, submission: { identifiers: { gNumber: { issue } } } });
    }
    expect(await evaluateCoverageJourney(library.site, { ...input, eligibility: { ...input.eligibility, membershipType: undefined } }, { policies })).toMatchObject({
      allowed: false, missingFacts: ['submissionMapping'], submission: null,
    });
  });
  it('exercises verified rider-only applications once using a synthetic authored Site assignment', async () => {
    const s = riderOnlyJourneySite();
    const { input } = createCoverageJourneyFixture(s, 'li-term', { applicantKey: 'member', mode: 'rider-only' });
    input.existingPolicy = { policyId: 'mock-existing-1', ownerReference: 'mock-owner' };
    const policies = createMockPolicyVerificationService([policyFixture(s.siteKey)], now);
    const result = await evaluateCoverageJourney(s, input, { policies, now, existingLifeAmount: 0 });
    expect(result, JSON.stringify(result)).toMatchObject({ allowed: true, skipPayment: true, skipBeneficiary: true, submission: { amount: 0, existingAmount: 100000, existingPolicyId: 'mock-existing-1' } });
    expect(result.submission?.riders).toHaveLength(1);
    for (const patch of [{ existingPolicy: undefined }, { amount: 100000 }, { jurisdiction: 'FR-Paris' }, { attestations: [] }]) expect(await evaluateCoverageJourney(s, { ...input, ...patch }, { policies, now })).toMatchObject({ allowed: false, submission: null });
  });
  it('verifies increases against service evidence and rejects stale, inactive, wrong-scope or failed verification', async () => {
    const s = site('asce'), { input } = createCoverageJourneyFixture(s, 'li-term', { applicantKey: 'member', mode: 'increase' });
    input.amount = 150000; input.existingPolicy = { policyId: 'mock-existing-1', ownerReference: 'mock-owner' };
    const record = policyFixture(s.siteKey);
    for (const patch of [{ status: 'lapsed' as const }, { expiresAt: now() }, { siteKey: 'waepa' }, { permittedChanges: [] }]) {
      const policies = createMockPolicyVerificationService([{ ...record, ...patch }], now);
      expect(await evaluateCoverageJourney(s, input, { policies, now })).toMatchObject({ allowed: false, submission: null });
    }
    expect((await evaluateCoverageJourney(s, input, { policies: { verify: async () => { throw new Error('offline'); } }, now })).errors).toContain('Policy verification unavailable');
    expect((await evaluateCoverageJourney(s, input, { policies: { verify: async () => ({ status: 'verified', source: 'mock', policy: { ...record, productKey: 'li-add' } }) }, now })).allowed).toBe(false);
    const policies = createMockPolicyVerificationService([record], now);
    expect((await evaluateCoverageJourney(s, input, { policies, now })).allowed).toBe(true);
    expect((await evaluateCoverageJourney(s, { ...input, amount: record.amount }, { policies, now })).allowed).toBe(false);
  });
  it('resolves synthetic dependent defaults, attestations and withdrawal cleanup through the compiler', () => {
    const source = syntheticJourneySource(), p = journeyAssignment(source, 'example', 'li-term');
    p.dependentElections = [
      { key: 'dependent-choice', applicantKey: 'spouse', defaultSelected: true, amountChoices: [500, 1000], fixedAmount: null, maximumAgeYears: null, attestation: 'Confirm dependent election', signatureRequired: false, visitsPerYear: null },
      { key: 'dependent-fixed', applicantKey: 'child', defaultSelected: true, amountChoices: [], fixedAmount: 50, maximumAgeYears: null, attestation: 'Confirm child election', signatureRequired: false, visitsPerYear: 1 },
    ];
    const policy = resolveCoverageJourneyPolicy(journeyLibrary('example', source).site, 'li-term')!;
    expect(reconcileDependentElections(policy, {}, true)).toMatchObject({ allowed: false, elections: { 'dependent-choice': { selected: true, amount: 500 }, 'dependent-fixed': { selected: true, amount: 50 } } });
    expect(reconcileDependentElections(policy, { 'dependent-choice': { selected: true, amount: 1000, attested: true }, 'dependent-fixed': { selected: true, attested: true } }).allowed).toBe(true);
    expect(reconcileDependentElections(policy, { 'dependent-choice': { selected: true, amount: 750, attested: true } }).allowed).toBe(false);
    expect(reconcileDependentElections(policy, { 'dependent-fixed': { selected: false, amount: 500, attested: true }, orphan: { selected: true, amount: 100 } }).elections).toEqual({ 'dependent-choice': { selected: false, amount: null, attested: false, signatureRequired: false }, 'dependent-fixed': { selected: false, amount: null, attested: false, signatureRequired: false } });
  });
  it("evaluates WAEPA children individually on schedule/calendar boundaries and spouse-only primary coverage", () => {
    const s = site("waepa");
    const result = resolveScheduledChildren(s, "li-group-term", [{ key: "young", birthDate: "2026-04-03" }, { key: "older", birthDate: "2026-04-02" }], "2026-10-02", { member: 100000, spouse: 0 });
    expect(result).toMatchObject({ allowed: true, children: [{ key: "young", amount: 1000 }, { key: "older", amount: 10000 }] });
    expect(resolveScheduledChildren(s, "li-group-term", [{ key: "child", birthDate: "2020-10-02" }], "2026-10-02", { member: 0, spouse: 10000 })).toMatchObject({ allowed: true, children: [{ amount: 5000 }] });
    expect(resolveScheduledChildren(s, "li-group-term", [{ key: "child", birthDate: "2000-10-02" }], "2026-10-02", { member: 100000, spouse: 0 }).allowed).toBe(false);
    expect(resolveScheduledChildren(s, "li-group-term", [{ key: "child", birthDate: "2026-02-30" }], "2026-10-02", { member: 100000, spouse: 0 }).allowed).toBe(false);
    expect(resolveScheduledChildren(s, "li-group-term", [{ key: "a", birthDate: "2020-01-01" }, { key: "a", birthDate: "2021-01-01" }], "2026-10-02", { member: 100000, spouse: 0 }).allowed).toBe(false);
    expect(applicantAge("2000-02-29", "2025-02-28")?.ageYears).toBe(24);
    expect(applicantAge("2000-02-29", "2025-03-01")?.ageYears).toBe(25);
  });
  it("accepts a complete child-only WAEPA candidate with spouse-linked schedule and no child health/payment", async () => {
    const s = site("waepa"), p = resolveCoverageJourneyPolicy(s, "li-group-term")!;
    const q = p.questions.find(q => q.applicantKey === "child" && q.modes.includes("new"))!;
    const input: CoverageJourneyInput = { productKey: "li-group-term", applicantKey: "child", mode: "new", amount: 5000, memberAmount: 0, spouseAmount: 10000, onlyChild: true, membershipConfirmed: true, eligibility: { ageYears: 10, ageDays: 3652, activeMilitary: false, fullTimeStudent: true, selectedPlans: [{ productKey: "li-group-term", categoryKey: "LI", applicantKey: "spouse" }] }, jurisdiction: "US-PA", election: { riders: [], riderAmounts: {} }, attestations: [q.attestationKey] };
    const result = await evaluateCoverageJourney(s, input, { policies: createMockPolicyVerificationService([]) });
    expect(result).toMatchObject({ allowed: true, skipPayment: true, questions: { healthPage: null }, submission: { amount: 5000, payment: null } });
    expect((await evaluateCoverageJourney(s, { ...input, spouseAmount: undefined }, { policies: createMockPolicyVerificationService([]) })).allowed).toBe(false);
  });

  it('retains approved ASCE underwriting bands and the assigned QD questionnaire for QD and FUW', () => {
    const s = site('asce');
    expect(resolveJourneyUnderwriting(s, 'li-10yr', 'member', 40, 500000)).toMatchObject({ status: 'resolved', pathway: 'QD', healthPage: 'health-qd' });
    expect(resolveJourneyUnderwriting(s, 'li-10yr', 'member', 61, 500001)).toMatchObject({ status: 'resolved', pathway: 'FUW', healthPage: 'health-qd' });
    expect(resolveJourneyUnderwriting(s, 'li-10yr', 'member', 65, 100000)).toMatchObject({ status: 'resolved', pathway: 'FUW' });
    expect(resolveJourneyUnderwriting(s, 'li-10yr', 'member', 70, 100000).status).toBe('unresolved');
    const q = resolveCoverageJourneyPolicy(s, 'li-10yr')!.questions.find(q => q.applicantKey === 'member' && q.modes.includes('new'))!;
    for (const pathway of ['QD', 'FUW']) expect(resolveQuestionParticipation(s, 'li-10yr', 'member', 'new', { smoker: 'no' }, [q.attestationKey], [], pathway)).toMatchObject({ allowed: true, healthPage: 'health-qd' });
  });
  it('checks shared rider age, combined-benefit and new-applicant floors with a synthetic policy', () => {
    // A unit-policy input retains the former FPO boundary coverage without
    // enrolling an obsolete Site or asserting its historical values as defaults.
    const effective = site('asce').configuration.products.find(p => p.productKey === 'li-term')!.selectionPolicies[0].value as SelectionPolicy;
    const key = 'synthetic-future-purchase';
    const p: SelectionPolicy = { ...effective, riders: [{
      key, included: false, applicants: ['member'], requires: [], incompatible: [], excludedJurisdictions: [],
      minimumBase: 0, maximumAge: 49, amount: { kind: 'choices', values: [100, 500, 1000, 7000], default: 500 },
      amountCap: { baseFraction: 0.25, combinedMaximum: 12500, minimumNewAmount: 500 },
    }] };
    const election = { riders: [key], riderAmounts: { [key]: 7000 } };
    const facts = { mode: 'new' as const, applicantKey: 'member', baseAmount: 10000, ageYears: 49 };
    expect(reconcileCoverageSelection(p, facts, election).election.riderAmounts[key]).toBe(500);
    expect(reconcileCoverageSelection(p, { ...facts, baseAmount: 12400 }, election).election.riders).toEqual([]);
    expect(reconcileCoverageSelection(p, { ...facts, ageYears: 50 }, election).election.riders).toEqual([]);
    expect(reconcileCoverageSelection(p, { ...facts, baseAmount: 2000 }, { riders: [key], riderAmounts: { [key]: 100 } }).election.riderAmounts[key]).toBe(500);
  });
  it('requires association/class mapping dimensions and preserves independent identifier roles once', () => {
    const p = structuredClone(resolveCoverageJourneyPolicy(site('asce'), 'li-term')!);
    p.associationChoices = [{ key: 'synthetic-association', label: 'Synthetic association' }];
    const mapping = structuredClone(p.mappings[0]);
    mapping.when = { applicantKey: 'member', mode: 'new', associationKey: 'synthetic-association', applicantClass: 'synthetic-class' };
    mapping.identifiers.gNumber = { display: 'Display', rating: 'Rating', issue: 'Issue', xml: 'XML', pdf: 'PDF', portalDummy: 'Dummy' };
    p.mappings = [mapping];
    expect(resolveSubmissionMapping(p, { applicantKey: 'member', mode: 'new' }).status).toBe('needs-information');
    expect(resolveSubmissionMapping(p, { ...mapping.when, associationKey: 'unknown' }).status).toBe('unresolved');
    expect(resolveSubmissionMapping(p, { ...mapping.when, applicantClass: undefined }).status).toBe('needs-information');
    expect(resolveSubmissionMapping(p, { ...mapping.when, applicantClass: 'unknown' }).status).toBe('unresolved');
    expect(resolveSubmissionMapping(p, mapping.when)).toEqual({ status: 'resolved', mapping });
  });
  it('retains the ASCE spouse-only residency exception', () => {
    const s = site('asce');
    expect(resolveNormalizedResidency(s, 'di-ltd', 'member', { jurisdiction: 'US-NH' }).allowed).toBe(true);
    expect(resolveNormalizedResidency(s, 'di-ltd', 'spouse', { jurisdiction: 'US-NH' }).allowed).toBe(false);
    expect(resolveNormalizedResidency(s, 'di-ltd', 'member', { jurisdiction: 'US-VT' }).allowed).toBe(false);
  });
  it('uses stable authored health aliases and the same repeatable detail contract as the UI', () => {
    const source = syntheticJourneySource(), p = journeyAssignment(source, 'example', 'li-term');
    p.healthPageByUnderwriting = { QD: 'health-tele', FUW: 'health-tele' };
    const s = journeyLibrary('example', source).site;
    const { input } = createCoverageJourneyFixture(s, 'li-term', { applicantKey: 'member', mode: 'new' });
    const question = effectiveHealthFollowUps(s, 'health-tele', 'self')[0];
    const answers = { ...input.answers, [question.answer.id]: 'yes', 'health-li-q1-spouse': 'yes', unused: 'discard', 'tobacco-products': ['cigarettes'] };
    const resolve = (a: Record<string, unknown>) => resolveQuestionParticipation(s, 'li-term', 'member', 'new', a, input.attestations, [], 'QD');
    const missing = resolve(answers);
    expect(missing.missingFacts).toContain(question.collection);
    for (const key of ['health-li-q1-spouse', 'unused', 'tobacco-products']) expect(missing.cleanedAnswers).not.toHaveProperty(key);
    const details = Object.fromEntries(question.fields.map(field => [question.fieldToKey[field.id], field.options?.[0]?.value ?? (field.inputType === 'date' ? '2020-01-01' : field.format === 'month-year' ? '01/2020' : field.format === 'phone' ? '2025550123' : 'Mock detail')]));
    const accepted = resolve({ ...answers, [question.collection]: [{ ...details, orphan: 'discard' }] });
    expect(accepted, JSON.stringify(accepted)).toMatchObject({ allowed: true });
    expect(accepted.cleanedAnswers).toHaveProperty(question.collection, [details]);
    expect(resolve({ ...answers, [question.collection]: 'legacy text' }).allowed).toBe(false);
    expect(resolve({ ...answers, [question.collection]: [{}] }).allowed).toBe(false);
  });
  it('recompiles authored records idempotently without superseded captured product/application records', () => {
    const projected = freshStartLibraryData(journeyCatalog.data);
    const compiled = freshStartLibraryData(projected);
    for (const table of ['configurationDefinitions', 'configurationValues', 'riders', 'productRiders', 'eligibilityConstraints'] as const) {
      const originals = new Map(projected[table].map(row => [row.id, JSON.stringify(row)]));
      expect(originals.size, table).toBe(projected[table].length);
      const different = compiled[table].filter(row => JSON.stringify(row) !== originals.get(row.id));
      expect(different, JSON.stringify(different.slice(0, 1))).toEqual([]);
    }
  });
  it('fails closed on invalid authored versions or missing non-GI question assignments', () => {
    const source = syntheticJourneySource(), p = journeyAssignment(source, 'example', 'li-term');
    p.version = 9 as 1;
    expect(() => journeyLibrary('example', source)).toThrow();
    p.version = 1; p.questions = [];
    expect(resolveQuestionParticipation(journeyLibrary('example', source).site, 'li-term', 'member', 'new').allowed).toBe(false);
  });
});
