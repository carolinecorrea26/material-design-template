import contentBindings from '../../../../requirements/global/content-bindings.json';
import reviewPage from '../../../../requirements/parked/review.json';
import type { LibraryCatalog } from '../../../services/libraryCatalogService';
import type { EffectiveSite } from '../../../domain/effectiveSite';
import { isReviewPolicy } from '../../../domain/reviewPolicy';

export const reviewPolicyKey = 'shared.review-policy';
export const reviewPresentationKey = 'review-legal-section-presentation';
export const signingPreviewPath = 'prototypeHandoffs';
export const submissionPages = ['review', 'docusign', 'receipt'] as const;
export const isSubmissionValidationPage = (page: string): page is typeof submissionPages[number] =>
  submissionPages.some(key => key === page);
export const submissionPageLabels = { review: 'Review', docusign: 'DocuSign', receipt: 'Receipt' };

export function contentProjectionKey(key: string) {
  return [contentBindings[key as keyof typeof contentBindings] ?? key].flat()[0];
}

export function reviewLegalPresentation(data: LibraryCatalog['data']) {
  const definition = data.pages.find(page => page.key === 'review')?.definition.legalSections ?? reviewPage.definition.legalSections;
  return definition as typeof reviewPage.definition.legalSections;
}

/** Link the effective assignment to its single shared policy owner. */
export function reviewPolicyAssignment(data: LibraryCatalog['data'], site?: EffectiveSite) {
  const assignment = site?.configuration.reviewPolicies[0];
  const global = data.configurationValues.find(row => row.scope === 'global' && row.configurationKey === reviewPolicyKey);
  const value = site ? assignment?.value : global?.value;
  return {
    policy: isReviewPolicy(value) ? value : undefined,
    source: site ? assignment?.provenance.at(-1)?.sourceReference : global?.sourceReference,
  };
}
