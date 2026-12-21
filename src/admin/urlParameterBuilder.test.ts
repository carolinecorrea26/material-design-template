import { readFileSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';
import { normalizeInitialApplicationEntry, normalizeInitialCoverageEntry } from '../app/coverageEntryNavigation';
import { getEntryScopedCoverages } from '../config/client/getActiveClientCoverages';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../domain/prototypeLibrary';
import { buildSiteParameterUrl, initialUrlParameterSelection, urlHomeVariants, urlParameterChoices } from './urlParameterBuilder';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

const catalog = readSharedCatalogFile();
const library = resolvePrototypeLibrary(catalog.data, 'asce', 'test:url-builder');
const termProduct = library.products.find(product => product.id === 'li-term')!;
const termNumber = termProduct.gNumber!.primary!;
const baseUrl = 'https://portal.example.test/preview/?site=asce';

afterEach(() => {
  installPrototypeLibrary(null);
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

it('offers only Site products in the selected category and generates a URL the applicant runtime accepts', () => {
  const selection = { ...initialUrlParameterSelection, entry: 'start', applicant: 'member',
    categories: ['li'], products: [termNumber], featuredProduct: termNumber,
    amountProduct: termNumber, amount: '100000', lockAmount: true, preselect: true,
  };
  const choices = urlParameterChoices(library, selection);
  expect(choices.productOptions).toContainEqual({ value: termNumber, label: expect.stringContaining(termProduct.name) });
  expect(choices.offeredCategories.map(option => option.value)).toEqual(['li']);
  expect(urlParameterChoices(library, { ...selection, categories: ['di'] }).productOptions.map(option => option.value)).not.toContain(termNumber);

  installPrototypeLibrary(library);
  const url = buildSiteParameterUrl(baseUrl, selection, false);
  expect(normalizeInitialCoverageEntry(url, '/preview/', false)).toBeNull();
  const destination = normalizeInitialApplicationEntry(url, '/preview/', false)!;
  expect(destination.pathname).toBe('/preview/membership');
  expect(Object.fromEntries(destination.searchParams)).toEqual({
    site: 'asce', applicant: 'member', category: 'li', prods: termNumber, featured_prod: termNumber,
    amt: termNumber + '_100000', dprods: termNumber, preselect: 'TRUE',
  });
  window.history.replaceState(null, '', destination.pathname + destination.search);
  expect(getEntryScopedCoverages(library).map(product => ({ id: product.id, featured: product.featured, applicants: product.applicants })))
    .toEqual([{ id: termProduct.id, featured: true, applicants: ['member'] }]);
});

it('adds the required category for a product-only filter and mirrors the query for the standalone router', () => {
  const url = buildSiteParameterUrl('file:///admin-center.html?site=asce#/', {
    ...initialUrlParameterSelection, products: [termNumber], variant: 'hero-image', template: 'multi',
  }, true);
  expect(url.searchParams.get('category')).toBe('all');
  expect(url.searchParams.get('variant')).toBe('hero-image');
  expect(url.hash).toBe('#/' + url.search);
  expect(normalizeInitialCoverageEntry(url, './', true)).toBeNull();
});

it('encodes multiple categories and omits a stale landing variant and invalid amount lock', () => {
  const url = buildSiteParameterUrl(baseUrl, {
    ...initialUrlParameterSelection, entry: 'advisor', categories: ['li', 'di'], firstCategory: 'di',
    variant: 'hero-image', amountProduct: termNumber, amount: '100,000', lockAmount: true,
  }, false);
  expect(url.search).toBe('?site=asce&form=advisor&category=li%2Cdi&firstCategory=di');
});

it('starts an unrestricted link with clean coverage scope', () => {
  window.sessionStorage.setItem('coverage-category-scope:asce', 'di');
  window.sessionStorage.setItem('coverage-product-scope:asce', 'G-99999-1');
  const url = buildSiteParameterUrl(baseUrl, initialUrlParameterSelection, false);
  expect(url.searchParams.get('category')).toBe('all');
  window.history.replaceState(null, '', url.pathname + url.search);
  expect(getEntryScopedCoverages(library).map(product => product.id).sort()).toEqual(library.products.map(product => product.id).sort());
});

it('limits landing page options to variants that work with the selected layout', () => {
  expect(urlHomeVariants(library, 'single')).toContain('hero-image');
  expect(urlHomeVariants(library, 'single')).not.toContain('quoteFirst');
  expect(urlHomeVariants(library, 'single')).not.toContain('default');
});
