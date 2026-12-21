import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it } from 'vitest';
import { createTheme, ThemeProvider } from '@mui/material';
import CoverageOptionsPanel from './CoverageOptionsPanel';
import { validateSharedCatalog } from '../../persistence/sharedCatalog';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../../domain/prototypeLibrary';
import { getCoverageCategories } from '../../config/coverageCategories';
import { groupCoveragesByCategory } from '../../utils/groupCoveragesByCategory';
import { getCoverageOfferingRanges } from '../../domain/coveragePresentation';
import { ClientIconContext } from '../content/ClientIconContext';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';

const catalog = validateSharedCatalog(readSharedCatalogFile());
const library = resolvePrototypeLibrary(catalog.data, 'asce', 'coverage-summary-test');
const term = library.products.find(product => product.id === 'li-term')!;
afterEach(() => installPrototypeLibrary(null));

it.each([['page', false, 'horizontal'], ['page', true, 'vertical'], ['drawer', false, 'horizontal'], ['drawer', true, 'horizontal']] as const)(
  'uses the %s tab layout at desktop=%s',
  (variant, desktop, orientation) => {
    installPrototypeLibrary(library);
    const theme = createTheme({ components: { MuiUseMediaQuery: { defaultProps: { defaultMatches: desktop } } } });
    const html = renderToStaticMarkup(<ThemeProvider theme={theme}><CoverageOptionsPanel variant={variant}
      content={library.content} coverages={library.products} coverageConfig={library.client.coverages} /></ThemeProvider>);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const tabs = doc.querySelector('[role="tablist"]')!;
    expect(tabs.getAttribute('aria-label')).toBe(library.content.home.coverageOptions.title);
    expect(tabs.getAttribute('aria-orientation') ?? 'horizontal').toBe(orientation);
    const selected = tabs.querySelector('[aria-selected="true"]')!;
    expect(selected.textContent).toMatch(/^Group /);
    expect(doc.getElementById(selected.getAttribute('aria-controls')!)?.getAttribute('aria-labelledby')).toBe(selected.id);
    const otherTabs = [...tabs.querySelectorAll('[aria-selected="false"]')];
    expect(otherTabs.length).toBeGreaterThan(0);
    expect(otherTabs.every(tab => Boolean(tab.textContent) === (orientation === 'vertical'))).toBe(true);
    expect(otherTabs.every(tab => tab.getAttribute('aria-label')?.startsWith('Group '))).toBe(true);
  },
);

it.each(['page', 'drawer'] as const)('puts QuickDecision guidance after the products in the %s presentation when the category supports it', variant => {
  installPrototypeLibrary(library);
  const render = (initialCategory: 'LI' | 'AD', products = library.products) => {
    const html = renderToStaticMarkup(<CoverageOptionsPanel variant={variant} initialCategory={initialCategory}
      content={library.content} coverages={products} coverageConfig={library.client.coverages} />);
    return new DOMParser().parseFromString(html, 'text/html').body;
  };
  const { availability, showMore } = library.content.help.quickDecision;
  const lifePanel = render('LI');
  const message = lifePanel.querySelector('[role="tabpanel"]')?.firstElementChild?.lastElementChild;
  expect(message?.textContent).toContain(availability);
  expect(message?.querySelector('button')?.textContent).toBe(showMore);
  expect(message?.previousElementSibling?.querySelectorAll('[data-coverage-summary]').length).toBeGreaterThan(0);

  const accidentalDeath = render('AD');
  const accidentalDeathTab = accidentalDeath.querySelector('[aria-selected="true"]');
  expect(accidentalDeathTab?.textContent).toBe('Group AD&D');
  expect(accidentalDeathTab?.getAttribute('aria-label')).toContain('Accidental Death and Dismemberment');
  expect(accidentalDeath.querySelector('[data-coverage-summary] h3')?.textContent).toBe('Group High-Limit Accident Insurance');
  expect(accidentalDeath.textContent).not.toContain(availability);
  expect(render('LI', []).textContent).not.toContain(availability);
});

it.each(['page', 'drawer'] as const)('shows the configured ASCE amounts beside each applicant in the %s surface', variant => {
  installPrototypeLibrary(library);
  const html = renderToStaticMarkup(<CoverageOptionsPanel variant={variant} content={library.content} coverages={library.products} coverageConfig={library.client.coverages} />);
  const doc = new DOMParser().parseFromString(html, 'text/html');
  expect(library.products.find(row => row.id === 'li-10yr')?.descriptionNotice).toBeTruthy();
  expect(doc.body.textContent).not.toContain('If you are already insured');
  const product = doc.querySelector('[data-coverage-summary="li-term"]')!;
  expect(product).not.toBeNull();
  expect(product.textContent).not.toContain('Available for:');
  expect(product.textContent).not.toContain('$0');
  expect(term.brochureUrl).toBeTruthy();
  expect(product.querySelector('h3 a')?.getAttribute('href')).toBe(term.brochureUrl);
  expect(product.querySelector('h3 a')?.textContent).toBe('Group Term Life Insurance');
  expect(product.querySelectorAll('[data-coverage-applicant]')).toHaveLength(term.applicants.length);
  const labels = { member: 'Member:', spouse: 'Spouse:', child: 'Child(ren):' };
  for (const applicant of term.applicants) expect(product.querySelector(`[data-coverage-applicant="${applicant}"] dt`)?.textContent).toBe(labels[applicant]);
  // CHG-106 confirmed the $10,000 ASCE minimum for either adult.
  expect(product.querySelector('[data-coverage-applicant="member"]')?.textContent).toBe('Member: $10k - $1M');
  expect(product.querySelector('[data-coverage-applicant="spouse"]')?.textContent).toBe('Spouse: $10k - $1M');
  expect(product.querySelector('[data-coverage-applicant="child"]')?.textContent).toBe('Child(ren): $10k');
});

it('uses the tab icon styling for WAEPA artwork as well as the default SVG icons', () => {
  const waepa = resolvePrototypeLibrary(catalog.data, 'waepa', 'coverage-summary-waepa-test');
  installPrototypeLibrary(waepa);
  const html = renderToStaticMarkup(<ClientIconContext value={waepa.client.branding}>
    <CoverageOptionsPanel variant="drawer" content={waepa.content} coverages={waepa.products} coverageConfig={waepa.client.coverages} />
  </ClientIconContext>);
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const selected = doc.querySelector('[role="tab"][aria-selected="true"]')!;
  expect(selected.querySelector('img.MuiTab-icon')?.getAttribute('src')).toBe('/client/waepa/icons/life.svg');
  expect(selected.querySelector('img')?.getAttribute('alt')).toBe('');
  expect(selected.textContent).toMatch(/^Group /);
});

it('responds to changed amount/minimum assignments without changing stored choices or adding applicants', () => {
  const product = structuredClone(term);
  product.applicants = ['spouse'];
  product.coverageAmounts = [
    { scope: { applicantType: 'member' }, selections: [{ type: 'amountList', values: [0, 1000, 2000000] }] },
    { scope: { applicantType: 'spouse' }, selections: [{ type: 'amountList', values: [0, 20000, 40000, 60000] }] },
    { scope: { applicantType: 'spouse', applicantClassId: 'example-class' }, selections: [{ type: 'amountList', values: [80000] }] },
  ];
  product.requirementPolicy!.find(row => row.configuration === 'coverage-new-application-minimum-amount')!.value = 30000;
  const before = structuredClone(product);
  expect(getCoverageOfferingRanges(product)).toEqual([{ applicant: 'spouse', minAmount: 40000, maxAmount: 80000 }]);
  expect(product).toEqual(before);
});

it('does not turn a zero-only or dependent-derived assignment into a base benefit', () => {
  const product = { ...term, applicants: ['member'] as typeof term.applicants, coverageAmounts: [{ selections: [{ type: 'amountList' as const, values: [0] }] }] };
  expect(getCoverageOfferingRanges(product)).toEqual([{ applicant: 'member', minAmount: undefined, maxAmount: undefined }]);
  expect(getCoverageOfferingRanges({ ...product, coverageAmounts: [{ derivedFrom: { applicantType: 'member', calculation: { type: 'percentage', value: 50 } } }] })).toEqual([{ applicant: 'member', minAmount: undefined, maxAmount: undefined }]);
});

it('uses effective tab labels and product descriptions without repeating the category introduction', () => {
  const fixture = structuredClone(library);
  fixture.client.coverages.categoryNames = { LI: 'Life protection' };
  fixture.client.coverages.categorySectionLabels = { LI: 'Effective category heading' };
  fixture.content.coverage.categoryDescriptions.LI = 'Effective category introduction.';
  const product = fixture.products.find(product => product.id === 'li-term')!;
  product.name = 'Effective Group Term Life'; product.description = 'Effective product introduction.';
  delete product.brochureUrl;
  installPrototypeLibrary(fixture);
  expect(groupCoveragesByCategory(fixture.products).find(group => group.category.id === 'LI')?.category.label).toBe('Life protection');
  expect(getCoverageCategories(fixture.client.coverages.categoryNames).find(category => category.id === 'LI')?.label).toBe('Life protection');
  for (const variant of ['page', 'drawer'] as const) {
    const html = renderToStaticMarkup(<CoverageOptionsPanel variant={variant} content={fixture.content} coverages={fixture.products} coverageConfig={fixture.client.coverages} />);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.querySelector('[role="tab"][aria-label="Group Life protection"]')).not.toBeNull();
    expect(doc.querySelector('[data-coverage-summary="li-term"] h3 a')).toBeNull();
    expect(doc.querySelector('[data-coverage-summary="li-term"] h3')?.textContent).toContain('Group Effective Term Life');
    expect(doc.body.textContent).toContain('Effective product introduction.');
    expect(doc.body.textContent).not.toContain('Effective category heading');
    expect(doc.body.textContent).not.toContain('Effective category introduction.');
  }
});
