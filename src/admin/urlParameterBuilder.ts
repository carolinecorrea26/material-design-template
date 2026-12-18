import { coverageEntryProductNumbers, restrictCoverageProducts } from '../config/client/coverageProductScope';
import { resolveAvailableApplicants, restrictCoverageApplicants } from '../config/client/coverageApplicantScope';
import { restrictCoverageCategories } from '../config/client/coverageCategoryScope';
import { getCoverageCategories } from '../config/coverageCategories';
import { resolveHomePresentation } from '../config/homepagePresentation';
import { DEFAULT_TEMPLATE, layoutForTemplate } from '../config/template/resolveTemplate';
import { ASSOCIATION_QUERY_PARAM } from '../data/activeAssociation';
import type { HomePageVariant } from '../domain/configuration';
import type { CoverageDefinition } from '../domain/coverage';
import type { PrototypeLibrary } from '../domain/prototypeLibrary';
import type { RatePresentationPolicy } from '../domain/ratePresentation';
import { requirementUrlContract, requirementUrlValues } from '../domain/requirementUrlParameters';

export type UrlParameterSelection = {
  entry: string;
  association: string;
  applicant: string;
  categories: string[];
  products: string[];
  featuredProduct: string;
  firstCategory: string;
  amountProduct: string;
  amount: string;
  lockAmount: boolean;
  preselect: boolean;
  variant: string;
  template: string;
};

export const initialUrlParameterSelection: UrlParameterSelection = {
  entry: '', association: '', applicant: '', categories: [], products: [],
  featuredProduct: '', firstCategory: '', amountProduct: '', amount: '',
  lockAmount: false, preselect: false, variant: '', template: '',
};

export function urlParameterChoices(library: PrototypeLibrary, selection: UrlParameterSelection) {
  const people = library.client.applicantExperience?.coveredPeople;
  const availableApplicants = resolveAvailableApplicants(people);
  const applicantOptions = requirementUrlValues('applicant').filter(option =>
    option.split(',').every(person => availableApplicants.some(applicant => person === applicant)),
  );
  const products = restrictCoverageApplicants(library.products, resolveAvailableApplicants(people, selection.applicant));
  const categoryDefinitions = getCoverageCategories(library.client.coverages.categoryNames ?? {});
  const categoryOptions = categoryDefinitions
    .filter(category => products.some(product => product.categoryId === category.id))
    .map(category => ({ label: category.label, value: category.id.toLowerCase() }));
  const categories = selection.categories.filter(value => categoryOptions.some(option => option.value === value));
  const categoryProducts = restrictCoverageCategories(products, categories.length ? categories.join(',') : null);
  const productOptions = productNumberOptions(categoryProducts, product => coverageEntryProductNumbers(product, library.site));
  const scopedProducts = selection.products.filter(value => productOptions.some(option => option.value === value));
  const offered = restrictCoverageProducts(categoryProducts, scopedProducts.length ? scopedProducts.join(',') : null, library.site);
  const offeredCategories = categoryOptions.filter(option => offered.some(product => product.categoryId.toLowerCase() === option.value));
  const presentationProducts = productNumberOptions(offered, product => coverageEntryProductNumbers(product));
  return { applicantOptions, categoryOptions, productOptions, offeredCategories, presentationProducts };
}

function productNumberOptions(products: CoverageDefinition[], getNumbers: (product: CoverageDefinition) => string[]) {
  const byNumber = new Map<string, Set<string>>();
  for (const product of products) {
    for (const number of getNumbers(product)) {
      const names = byNumber.get(number) ?? new Set<string>();
      names.add(product.name);
      byNumber.set(number, names);
    }
  }
  return Array.from(byNumber, ([value, names]) => ({ value, label: [...names].join(' / ') + ' · ' + value }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function validUrlBenefitAmount(value: string) {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

export function urlHomeVariants(library: PrototypeLibrary, template: string) {
  const layout = template === 'single' || template === 'multi' || template === 'express' ? template : library.client.features?.defaultTemplate ?? DEFAULT_TEMPLATE;
  const policy = library.site.configuration.ratePresentationPolicies[0]?.value as RatePresentationPolicy | undefined;
  return (requirementUrlValues('variant') as HomePageVariant[]).filter(variant => resolveHomePresentation(variant, policy, layoutForTemplate(layout)) === variant);
}

export function buildSiteParameterUrl(baseUrl: string, selection: UrlParameterSelection, standalone: boolean) {
  const url = new URL(baseUrl);
  const { searchParams } = url;
  if (selection.entry === 'start') searchParams.set('apply', 'form');
  else if (selection.entry) searchParams.set('form', selection.entry);
  if (selection.association) searchParams.set(ASSOCIATION_QUERY_PARAM, selection.association);
  if (selection.applicant) searchParams.set('applicant', selection.applicant);
  const { requiredParameter } = requirementUrlContract('prods').entryValidation!;
  searchParams.set(requiredParameter, selection.categories.join(',') || 'all');
  if (selection.products.length) searchParams.set('prods', selection.products.join(','));
  if (selection.featuredProduct) searchParams.set('featured_prod', selection.featuredProduct);
  else if (selection.firstCategory) searchParams.set('firstCategory', selection.firstCategory);
  if (selection.amountProduct && validUrlBenefitAmount(selection.amount)) {
    searchParams.set('amt', `${selection.amountProduct}_${Number(selection.amount)}`);
    if (selection.lockAmount) searchParams.set('dprods', selection.amountProduct);
  }
  if (selection.preselect) searchParams.set('preselect', requirementUrlValues('preselect')[0]);
  if (selection.variant && !selection.entry) searchParams.set('variant', selection.variant);
  if (selection.template) searchParams.set('template', selection.template);
  if (standalone) url.hash += url.search;
  return url;
}
