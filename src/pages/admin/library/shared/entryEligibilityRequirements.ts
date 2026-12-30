import eligibility from '../../../../../requirements/global/rules/applicability/eligibility.json';
import bindings from '../../../../../requirements/global/configurations/bindings.json';

export const childLimitPath = 'fieldCollections.children.maxItems';
export const membershipConfigurationPaths = [
  'applicantExperience.membershipLookup',
  'applicantExperience.membershipDisqualifications',
];
export const eligibilityConfigurationPaths = [
  'applicantExperience.eligibilityDisqualifications',
  ...eligibility.configurations.flatMap(id => bindings[id as keyof typeof bindings] ?? []),
  childLimitPath,
];

export const isEntryEligibilityPage = (page: string) => page === 'membership' || page === 'eligibility';

export const entryValidationSettings: Record<string, string> = {
  'membership-configured-disqualification': 'applicantExperience.membershipDisqualifications',
  'applicant-ineligible': 'applicantExperience.eligibilityDisqualifications',
  'eligible-state-required': bindings['eligible-states'],
  'child-required': bindings['child-collection-mode'],
  'repeated-entry-values': childLimitPath,
};
