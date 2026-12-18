import StoryExampleLinks from './StoryExampleLinks';

import type { CollectionPage } from './collectionRequirements';

export const collectionStoryExamples = {
  payment: {
    intake: [
      ['pages-payment-whole-page--empty', 'Optional collection'],
      ['pages-payment-whole-page--required', 'Required collection'],
      ['pages-payment-whole-page--no-products', 'No applied-for products'],
    ],
    entry: [
      ['pages-payment-whole-page--restored-bank-account', 'Restored bank details'],
      ['pages-payment-whole-page--bill-me', 'Bill me'],
      ['pages-payment-whole-page--shared-choices', 'Shared choices'],
      ['pages-payment-whole-page--locked-frequency', 'Locked frequency'],
    ],
    checks: [],
    approval: [['pages-payment-whole-page--after-approval', 'Save payment details after approval']],
  },
  beneficiary: {
    intake: [
      ['pages-beneficiary-whole-page--optional-participation', 'Optional participation'],
      ['pages-beneficiary-whole-page--member-and-spouse', 'Separate member and spouse records'],
      ['pages-beneficiary-whole-page--no-applicable-coverage', 'No applicable coverage'],
    ],
    entry: [
      ['pages-beneficiary-whole-page--add-beneficiary-dialog', 'Add an individual or trust'],
      ['pages-beneficiary-whole-page--edit-individual-dialog', 'Edit an individual'],
      ['pages-beneficiary-whole-page--edit-trust-dialog', 'Edit a trust'],
      ['pages-beneficiary-whole-page--apply-to-other-coverages', 'Apply to other coverages'],
    ],
    checks: [['pages-beneficiary-whole-page--empty', 'Required records and allocation checks']],
    approval: [['pages-beneficiary-whole-page--after-approval', 'Save beneficiary records after approval']],
  },
} as const;

export default function CollectionStoryExamples({ page, stage }: {
  page: CollectionPage; stage: keyof typeof collectionStoryExamples[CollectionPage];
}) {
  return <StoryExampleLinks stories={collectionStoryExamples[page][stage]} />;
}
