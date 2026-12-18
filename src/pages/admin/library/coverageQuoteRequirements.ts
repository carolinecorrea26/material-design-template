import quoting from '../../../../requirements/global/configurations/quoting.json';
import coverage from '../../../../requirements/mappings/requirements/coverage.json';
import bindings from '../../../../requirements/global/configuration-bindings.json';

export const coverageQuoteConfigurationIds = new Set([
  ...coverage.configurations, ...quoting.configurations.map(definition => definition.id),
  'home-variant', 'category-names', 'product-names',
]);

export const coverageQuoteConfigurationPaths = new Set([...coverageQuoteConfigurationIds].flatMap(id => {
  const path = bindings[id as keyof typeof bindings];
  return path ? [path] : [];
}));

export type CoverageQuoteValidationPage = 'coverage-quote' | 'coverage' | 'quote' | 'home';
export const isCoverageQuoteValidationPage = (page: string): page is CoverageQuoteValidationPage =>
  ['coverage-quote', 'coverage', 'quote', 'home'].includes(page);
