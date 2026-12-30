import { LocalStorageAdapter } from '../persistence/localAdapter';
import { createPortalDataRepository } from '../repositories/portalDataRepository';
import { afterEach, expect, it } from 'vitest';
import { installPrototypeLibrary, resolvePrototypeLibrary } from './prototypeLibrary';
import { resolveApplicationCoverage } from './coverageRuntime';
import { reconcileApplicationRiders } from './applicationRiders';
import { groupReceiptDecisions } from './receiptGroups';
import { buildSelectedCoverageEntries } from '../utils/coverageDecisions';
import { createLibraryDraft, editDraftExperience, editDraftRiders } from './libraryDraft';
import { csvRows, parseTextRateTable } from './rateTableImport';
import { getClientPageFields } from '../config/clientFields/getClientPageFields';
import { getSurfaceFields } from '../config/fields/storedSurfaces';
import { quoteEligibilityPresentation } from '../app/sections/ConfiguredEligibilityFields';
import { filterEligibleStateOptions } from './applicantExperience';
import { freshStartSource } from './freshStartCatalog';
import { journeyCatalog, journeyLibrary } from '../test/journeyFixtures';
import cseaEligibility from '../../requirements/sites/csea/configurations/eligibility.json';
import cseaFields from '../../requirements/sites/csea/fields/overrides.json';
import type { FieldDefinition } from './fields';
const library = journeyLibrary('csea');
const di = library.products.find(p => p.id === 'di-ltd')!;
const eligibleStates = cseaEligibility.configurations['eligible-states'];
// Authored CSEA amount choices, in authored order.
const authoredAmounts = (pattern: string) => (freshStartSource().siteProducts.csea.catalog?.amountOptions ?? []).filter(row => row.amountPatternKey === pattern).sort((a, b) => a.position - b.position).map(row => Number(row.value));
const facts = { membership: 'yes', 'birth-date': '1990-01-01', 'state-province': 'NY', 'hours-worked-per-week': 40, 'average-monthly-income': 5000, 'csea-occupation-group': 'group-1-clerical', dependents: ['spouse','child'], coverageSelections: ['di-ltd'], productApplicants: { 'di-ltd': ['member'] }, coverageAmounts: { 'di-ltd:member': 1000 }, coverageWaitingPeriods: { 'di-ltd:member': '0-day-accident-7-day-sickness' }, coverageMaxBenefitPeriods: { 'di-ltd:member': '12-months' } };
afterEach(() => installPrototypeLibrary(null));
it('filters quote and application state options using the same site setting without mutating stored options', () => {
  window.history.replaceState(null, '', '/?site=csea');
  installPrototypeLibrary(library);
  const raw = getSurfaceFields('quoteInputs').find(field => field.id === 'state-province')!.options!;
  const quote = quoteEligibilityPresentation().fields.find(field => field.id === 'state-province')!.options!;
  const application = getClientPageFields('eligibility').find(field => field.id === 'state-province')!.options!;
  expect(quote).toEqual(raw.filter(option => eligibleStates.includes(option.value.replace(/^US-/, ''))));
  expect(quote.map(option => option.value)).toEqual(application.map(option => option.value));
  expect(quote.length).toBeGreaterThan(0);
  expect(quote.length).toBeLessThan(raw.length);
  expect(getSurfaceFields('quoteInputs').find(field => field.id === 'state-province')!.options).toEqual(raw);

  window.history.replaceState(null, '', '/?site=asce');
  installPrototypeLibrary(journeyLibrary('asce'));
  expect(quoteEligibilityPresentation().fields.find(field => field.id === 'state-province')!.options)
    .toEqual(getSurfaceFields('quoteInputs').find(field => field.id === 'state-province')!.options);
});
it('preserves authored option order and labels, matching prefixed codes only when enabled', () => {
  const field = { id: 'state-province', options: [
    { value: 'US-NJ', label: 'New Jersey authored' },
    { value: 'CA', label: 'California authored' },
    { value: 'NY', label: 'New York authored' },
  ] } as FieldDefinition;
  expect(filterEligibleStateOptions(field, { eligibleStatesOnly: true, eligibleStates: ['NY', 'NJ'] }).options)
    .toEqual([field.options![0], field.options![2]]);
  expect(filterEligibleStateOptions(field, { eligibleStatesOnly: false, eligibleStates: ['NY'] })).toBe(field);
  expect(filterEligibleStateOptions({ ...field, id: 'other' }, { eligibleStatesOnly: true, eligibleStates: ['NY'] }).options).toEqual(field.options);
});
it('persists CSEA state and notice collection settings, and combines attestation without the old question', () => {
  expect(library.client.applicantExperience).toMatchObject({ eligibleStatesOnly: true, eligibleStates, childEligibility: { mode: 'notice-only' } });
  const membership = library.site.configuration.pages.find(p => p.key === 'membership')!;
  expect(membership.fields.find(f => f.key === 'membership')?.definition.label).toBe(cseaFields.fields.membership.label.self);
  expect(membership.fields.find(f => f.key === 'csea-performing-duties')?.included ?? false).toBe(false);
  expect(membership.fields.find(f => f.key === 'csea-occupation-group')?.included).toBe(true);
});
it('uses the membership occupation answer and supplied clerical choices/periods without the duplicate class input', () => {
  installPrototypeLibrary(library);
  const decision = resolveApplicationCoverage(di, 'member', facts, library.products);
  expect(decision.amounts).toEqual(authoredAmounts('{{site}}.di-ltd.benefit-amount.member.clerical.pattern'));
  expect(decision.amounts).toHaveLength(9);
  expect(decision.waitingPeriod.requiredValue).toBe('0-day-accident-7-day-sickness');
  expect(decision.benefitPeriod.requiredValue).toBe('12-months');
  expect(library.site.configuration.pages.find(p => p.key === 'coverage')?.fields.some(f => f.included && f.key.endsWith(':applicantClass'))).toBe(false);
});
it('defaults eligible attached benefits, preserves opt-outs, clears removed dependents without adding AD&D as a DI rider', () => {
  const initial = reconcileApplicationRiders(library.products, facts);
  expect(initial.coverageRiderAmounts).toMatchObject({ 'di-ltd:csea.spouse-accident:member': 500 });
  expect(initial.coverageRiders['di-ltd:csea.child-outpatient:member']).toBe(true);
  const optedOut = reconcileApplicationRiders(library.products, { ...facts, ...initial, coverageRiders: { ...initial.coverageRiders, 'di-ltd:csea.spouse-accident:member': false } });
  expect(optedOut.coverageRiders['di-ltd:csea.spouse-accident:member']).toBe(false);
  const removed = reconcileApplicationRiders(library.products, { ...facts, ...initial, dependents: [] });
  expect(removed.coverageRiders).toEqual({});
});
it('groups independent applicants once per product and retains attached beneficiary roles without extra DI decisions', () => {
  installPrototypeLibrary(library);
  const groups = groupReceiptDecisions(buildSelectedCoverageEntries(facts, library.products), facts);
  expect(groups).toHaveLength(1); expect(groups[0].entries).toHaveLength(1);
  expect(groups[0].attachedBenefits.map(b => b.applicant)).toEqual(expect.arrayContaining(['spouse','child']));
  const base = di;
  const entries = ['member','spouse','child'].map(applicant => ({ coverage: base, coverageId: base.id, applicant, underwriting: { status: 'resolved', underwritingType: 'FUW' } })) as Parameters<typeof groupReceiptDecisions>[0];
  expect(groupReceiptDecisions(entries, {})[0].entries).toHaveLength(3);
});
it('keeps Library draft choices Site-scoped and applies authored Site edits without changing another Site', async () => {
  const before = JSON.stringify(journeyCatalog.data);
  const draft = createLibraryDraft(await createPortalDataRepository(new LocalStorageAdapter(journeyCatalog.data)).open(), 'csea');
  const edited = editDraftRiders(editDraftExperience(draft, { ...library.client.applicantExperience, eligibleStates: ['NY','NJ'] }), 'di-ltd', di.riders!.map(r => r.dependentApplicant === 'spouse' ? { ...r, name: 'Spouse test benefit', defaultSelected: false } : r));
  expect(edited.data.configurationValues.filter(row => row.configurationKey.startsWith('draft.')).map(row => [row.siteKey, row.value])).toEqual(expect.arrayContaining([['csea', expect.objectContaining({ eligibleStates: ['NY','NJ'] })], ['csea', 'Spouse test benefit']]));
  expect(JSON.stringify(journeyCatalog.data)).toBe(before);
  // Draft rows stay detached from the authored projection (see libraryDraft.test).
  expect(resolvePrototypeLibrary(JSON.parse(JSON.stringify(edited.data)), 'csea', 'prototype:edited').client.applicantExperience?.eligibleStates).toEqual(eligibleStates);
  const source = structuredClone(freshStartSource());
  source.siteEligibility.csea = { configurations: { ...source.siteEligibility.csea.configurations, 'eligible-states': ['NY','NJ'] } };
  expect(journeyLibrary('csea', source).client.applicantExperience?.eligibleStates).toEqual(['NY','NJ']);
  expect(library.client.applicantExperience?.eligibleStates).toEqual(eligibleStates);
  const other = journeyLibrary('asce', source).client.applicantExperience;
  expect(other).toEqual(journeyLibrary('asce').client.applicantExperience);
  expect(other?.eligibleStatesOnly).not.toBe(true);
}, 20000);
it('imports quoted CSV and XML/HTML tables as plain cells, rejecting malformed and external entity input', () => {
  expect(csvRows('Amount,Rate\n"$10,000",$0.27')).toEqual([['Amount','Rate'],['$10,000','$0.27']]);
  expect(parseTextRateTable('<rates><rate><amount>10000</amount><premium>0.27</premium></rate></rates>', 'xml','XML')).toMatchObject({ kind: 'html-table', rows: [['10000','0.27']] });
  expect(() => parseTextRateTable('<!DOCTYPE rates><rates/>','xml','bad')).toThrow();
  expect(() => parseTextRateTable('Amount,Rate\n10000','csv','bad')).toThrow();
});

it('exposes member-only AD&D as its own AD product, reference table and independent election', () => {
  installPrototypeLibrary(library);
  const add = library.products.find(p => p.id === 'li-add')!;
  expect(add).toMatchObject({ categoryId: 'AD', applicants: ['member'] });
  expect(resolveApplicationCoverage(add, 'member', facts, library.products).amounts).toEqual(authoredAmounts('{{site}}.li-add.amount-pattern'));
  expect(library.site.configuration.products.find(p => p.productKey === 'li-add')?.journeyPolicies[0].value).toMatchObject({ dependentElections: [] });
  expect(library.site.configuration.pages.find(p => p.key === 'coverage')?.fields.some(f => f.included && f.key.endsWith(':existingMonthlyBenefit'))).toBe(false);
  expect(resolveApplicationCoverage(di, 'member', facts, library.products).selectable).toBe(true);
  const selected = { ...facts, coverageSelections: ['di-ltd','li-add'], productApplicants: { 'di-ltd': ['member'], 'li-add': ['member'] }, coverageAmounts: { 'di-ltd:member': 1000, 'li-add:member': 30000 } };
  expect(groupReceiptDecisions(buildSelectedCoverageEntries(selected,library.products), selected).map(g => g.coverage.id).sort()).toEqual(['di-ltd','li-add']);
});
