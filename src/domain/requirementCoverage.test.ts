import { expect, it } from 'vitest';
import { journeyCatalog, journeyLibrary } from '../migration/freshStartJourneyFixtures';
import { categoryEligibility, readCategoryEligibilityPolicy } from './categoryEligibilityPolicy';
import { resolveEffectiveEligibility } from './effectiveSite';
import { requirementCoverageRows } from './requirementCoverage';

const reviews = requirementCoverageRows(journeyCatalog.data);
// restoredSites.test.ts exercises Basic Protection Package work hours in the
// applicant adapter with its effective package eligibility requirements.
const hoursReviews = reviews.filter(row => row.id.endsWith('.work-hours') && row.productKey !== 'di-basic-protection');

it('resolves the reviewed records against their current canonical owners', () => {
  expect(reviews.filter(row => row.status === 'verified')).toHaveLength(19);
  expect(reviews.filter(row => row.status === 'accepted-exception')).toHaveLength(3);
  const changed = structuredClone(journeyCatalog.data);
  const constraint = changed.eligibilityConstraints.find(row => row.key === 'abe.di-ltd.approved-eligibility.member')!;
  constraint.minimumWorkHours = 40;
  expect(requirementCoverageRows(changed, 'abe').find(row => row.productKey === 'di-ltd')?.status).toBe('review-pending');
});

it.each(hoursReviews)('$siteKey/$productKey enforces the reviewed work-hours value', review => {
  const site = journeyLibrary(review.siteKey).site;
  const expected = review.owners[0].reviewedValue as number | null;
  expect(review.owners[0].column).toBe('minimumWorkHours');
  const evaluate = (workHoursPerWeek?: number) => resolveEffectiveEligibility(site, review.productKey!, 'member', {
    ageYears: 35, workHoursPerWeek, averageMonthlyIncome: 10000, activeMilitary: false,
    firmMemberCount: 3, selectedPlans: [],
  });
  expect(evaluate(expected ?? 0)).toMatchObject({ status: 'resolved', eligible: true });
  if (expected !== null) {
    expect(evaluate(expected - 1)).toMatchObject({ status: 'resolved', eligible: false });
    expect(evaluate().status).toBe('needs-information');
  }
});

it.each(['di-step-rated', 'di-level-rated'])('uses AMA active work with no hours threshold for %s', product => {
  const site = journeyLibrary('ama').site;
  expect(resolveEffectiveEligibility(site, product, 'member', {
    ageYears: 35, membershipType: 'physician', activelyAtWork: true, workHoursPerWeek: 0,
  })).toMatchObject({ status: 'resolved', eligible: true });
  expect(resolveEffectiveEligibility(site, product, 'member', {
    ageYears: 35, membershipType: 'physician', activelyAtWork: false, workHoursPerWeek: 100,
  })).toMatchObject({ status: 'resolved', eligible: false });
});

it.each([
  ['physician', ['LI', 'AD', 'DI', 'OO', 'SH']],
  ['resident', ['LI', 'DI', 'SH']],
  ['student', ['LI', 'SH']],
  ['retired', ['LI', 'SH']],
  ['spouse', ['LI']],
] as const)('applies the reviewed AMA category options for %s', (membership, expected) => {
  const site = journeyLibrary('ama').site;
  const policy = readCategoryEligibilityPolicy(site.configuration.categoryEligibilityPolicies);
  expect(['LI', 'AD', 'DI', 'OO', 'SH'].filter(category => categoryEligibility(policy, membership, category) === 'eligible')).toEqual(expected);
});

it('uses the scoped WAEPA GI military answer', () => {
  const site = journeyLibrary('waepa-gi').site;
  const evaluate = (activeMilitary?: boolean) => resolveEffectiveEligibility(site, 'li-group-term', 'member', { ageYears: 35, activeMilitary });
  expect(evaluate(false)).toMatchObject({ status: 'resolved', eligible: true });
  expect(evaluate(true)).toMatchObject({ status: 'resolved', eligible: false });
  expect(evaluate().status).toBe('needs-information');
});
