import { requirementPageValidations, requirementValidationPreview, requirementWorkflowValidations } from '../../../../domain/requirementValidations';
import { entryValidationSettings } from '../shared/entryEligibilityRequirements';
import { humanize } from '../shared/libraryRecordColumns';
import type { ValidationRow } from './ValidationLibrary';

export const sharedEligibilityCheckIds = new Set(['eligible-state-required', 'eligibility-available-coverage']);
const homeChecks = requirementWorkflowValidations('home');
const coverageChecks = requirementPageValidations('coverage', 'binding');
const quoteChecks = requirementWorkflowValidations('quote-calculator');
const coverageIds = new Set(coverageChecks.map(check => check.id));
const reviewCoverageChecks = requirementPageValidations('review', 'binding').filter(check => coverageIds.has(check.id));
export const sharedReviewCoverageCheckIds = new Set(reviewCoverageChecks.map(check => check.id));
const scopes = [
  { page: 'home', name: 'Home', checks: homeChecks },
  { page: 'coverage', name: 'Coverage', checks: coverageChecks },
  { page: 'quote', name: 'Quote', checks: quoteChecks },
  { page: 'review', name: 'Review', checks: reviewCoverageChecks },
  { page: 'eligibility', name: 'Eligibility', checks: requirementPageValidations('eligibility', 'binding').filter(check => sharedEligibilityCheckIds.has(check.id)) },
] as const;
const byDefinition = new Map<string, { check: (typeof scopes)[number]['checks'][number]; pages: string[]; triggers: string[] }>();
for (const { page, name, checks } of scopes) for (const check of checks) {
  const entry = byDefinition.get(check.id) ?? { check, pages: [], triggers: [] };
  entry.pages.push(page);
  entry.triggers.push(...check.triggers.map(trigger => `${name} · ${humanize(trigger)}`));
  byDefinition.set(check.id, entry);
}
// Quote validates its answers before the shared elections and checks standalone entry afterward.
const orderedIds = new Set([...quoteChecks.slice(0, 1), ...coverageChecks, ...quoteChecks.slice(1), ...homeChecks].map(check => check.id));
const contentPaths: Record<string, string> = {
  'coverage-category-election': 'coverage.selectAtLeastOneCategoryError',
  'coverage-reveal-fields': 'coverage.correctErrorsMessage',
};

export function coverageQuotePageValidationRows(availabilityMessage: string, content?: { key: string; value: unknown }[]): ValidationRow[] {
  const message = (check: (typeof scopes)[number]['checks'][number]) => {
    if (check.id === 'eligibility-available-coverage') return availabilityMessage;
    const assigned = content?.find(row => row.key === contentPaths[check.id])?.value;
    return typeof assigned === 'string' ? assigned
      : check.message ? requirementValidationPreview(check.id) : 'Determined by the effective election policy.';
  };
  return [...orderedIds].map(id => byDefinition.get(id)!).map(({ check, pages, triggers }) => ({
    id: `requirements:coverage-quote:${check.id}`, page: 'coverage-quote', pages: ['coverage-quote', ...pages],
    pageLabel: pages.map(page => page === 'home' ? 'Home Quote entry' : humanize(page)).join(' / '),
    field: null, label: 'Page', level: 'Page', rule: check.name, required: null, triggers,
    message: message(check),
    when: check.statement,
    configurationPath: sharedEligibilityCheckIds.has(check.id) ? entryValidationSettings[check.id] : undefined,
    templates: pages.some(page => page === 'coverage' || page === 'eligibility') ? undefined : ['multi', 'express'],
  }));
}
