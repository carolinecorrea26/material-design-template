import { isApplicationDetailPage } from './shared/applicationDetailRequirements';
import { isCollectionPage } from './shared/collectionRequirements';
import { isCoverageQuoteValidationPage } from './shared/coverageQuoteRequirements';
import { isEntryEligibilityPage } from './shared/entryEligibilityRequirements';
import { isHealthValidationPage } from './shared/healthRequirements';
import { isSubmissionValidationPage } from './shared/submissionRequirements';
import { isWorkflowValidationPage } from './shared/workflowLibrary';

const domainAliases: Record<string, string> = {
  'client-information': 'overview', 'site-preview': 'overview',
  templates: 'configurations', themes: 'configurations', 'url-parameters': 'configurations', features: 'configurations',
  communications: 'emails', documents: 'content',
  'pages-fields': 'pages', 'site-details': 'pages', 'site-overview': 'pages',
  patterns: 'rules', flags: 'rules', validations: 'validation',
};

export function canonicalLibraryDomain(domain: string | undefined) {
  return domain && (domainAliases[domain] ?? domain);
}

export const isSharedValidationPage = (page: string) =>
  isCollectionPage(page) || isWorkflowValidationPage(page) || isEntryEligibilityPage(page) ||
  isCoverageQuoteValidationPage(page) || isApplicationDetailPage(page) || isHealthValidationPage(page) ||
  isSubmissionValidationPage(page);

const orderedRuleViews = new Set([
  'start-new', 'resume', 'form-transitions', 'entry-eligibility', 'coverage-quote',
  'application-details', 'health-underwriting', 'submission',
]);

export function isOrderedRuleView(domain: string | undefined, search: URLSearchParams) {
  return domain === 'rules' && orderedRuleViews.has(search.get('view') ?? '');
}

export function usesSharedLibraryScope(requestedDomain: string | undefined, search: URLSearchParams) {
  const domain = canonicalLibraryDomain(requestedDomain);
  if (domain === 'coverage' || domain === 'products') return true;
  if (domain === 'analytics') return true;
  if (domain === 'configurations') return search.get('table') !== 'express-records';
  if (domain === 'validation') return isSharedValidationPage(search.get('pages') ?? '');
  return isOrderedRuleView(domain, search);
}
