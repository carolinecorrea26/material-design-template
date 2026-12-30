import type { StoryExampleLink } from './StoryExampleLinks';

export const entryEligibilityExamples: Record<string, readonly StoryExampleLink[]> = {
  'membership-entry-and-submit': [
    ['pages-membership-whole-page--member-confirmed', 'Accepted Membership answer'],
    ['pages-membership-whole-page--association-selection', 'Association selection'],
  ],
  'membership-attestation-inline-stop': [
    ['pages-membership-whole-page--not-a-member', 'Disqualifying attestation'],
  ],
  'membership-follow-up-fields': [
    ['pages-membership-whole-page--new-or-current-membership', 'New or current membership'],
    ['pages-membership-whole-page--category-membership', 'Membership category choices'],
    ['pages-membership-whole-page--associate-membership-follow-up', 'Associate membership follow-up'],
  ],
  'eligibility-participation-and-submit': [
    ['pages-eligibility-whole-page--member', 'Member eligibility'],
    ['pages-eligibility-whole-page--applicant-only', 'Applicant-only configuration'],
  ],
  'state-province-from-postal-code': [
    ['pages-eligibility-your-information--zip-derived-state', 'State from ZIP code'],
    ['pages-eligibility-your-information--allowed-residency-options', 'Configured residency choices'],
  ],
  'eligibility-dependent-collection': [
    ['pages-eligibility-whole-page--member-and-spouse', 'Spouse fields'],
    ['pages-eligibility-whole-page--member-and-child', 'Child record collection'],
    ['pages-eligibility-whole-page--notice-only-children', 'Child notice-only configuration'],
  ],
  'tpa-member-lookup': [
    ['pages-eligibility-whole-page--matched-member-verification', 'Matched member on Eligibility Next'],
  ],
  'tpa-address': [
    ['coverage-commerce-memberverification--address-before-verification', 'Verification address example'],
  ],
  'tpa-method-decision': [
    ['coverage-commerce-memberverification--interactive', 'Verification methods and outcomes'],
  ],
};
