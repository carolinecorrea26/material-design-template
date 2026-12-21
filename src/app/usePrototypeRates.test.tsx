import { freshStartSource } from '../domain/freshStartCatalog';
import { readFileSync } from 'node:fs';
import { act, useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { usePrototypeRates } from './usePrototypeRates';
import { useCoverageState } from './useCoverageState';
import { ApplicationFormContext, type ApplicationFormValues } from './ApplicationFormContext';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../domain/prototypeLibrary';
import { candidateMockRatingService } from '../mock/client';
import EstimatedRate from '../components/coverage/EstimatedRate';
import { coverageStoryBaseValues } from '../components/coverage/coverageStoryScenarios';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

const data = readSharedCatalogFile().data;
let root: Root, container: HTMLDivElement;
const quote = vi.spyOn(candidateMockRatingService, 'quote');
let rates: ReturnType<typeof usePrototypeRates>;
let coverage: ReturnType<typeof useCoverageState>;
function Consumer({ amount = 100000, values = coverageStoryBaseValues, productKey = 'li-term' }: { amount?: number; values?: ApplicationFormValues; productKey?: string }) {
  const current = usePrototypeRates([{ productKey, applicant: 'member', amount }], values, 'monthly', 'coverage');
  useEffect(() => { rates = current; });
  return <EstimatedRate display={current.display(`${productKey}:member`)} suffix="/mo" />;
}
function CoverageConsumer() { const current = useCoverageState(); useEffect(() => { coverage = current; }); return null; }
function CoverageForm() {
  const [values, setValues] = useState<ApplicationFormValues>({ ...coverageStoryBaseValues, selectedCategoryChips: ['LI'] });
  return <ApplicationFormContext.Provider value={{ values, setPageValues: patch => setValues(current => ({ ...current, ...patch })), resetValues: () => {} }}><CoverageConsumer /></ApplicationFormContext.Provider>;
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  window.history.replaceState(null, '', '/?site=asce');
  installPrototypeLibrary(resolvePrototypeLibrary(data, 'asce', 'test:rates'));
  quote.mockClear();
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); installPrototypeLibrary(null); quote.mockClear(); vi.unstubAllGlobals(); });
it('displays a dummy rate without rating answers or a service call', async () => {
  await act(async () => root.render(<Consumer values={{}} />));
  expect(quote).not.toHaveBeenCalled();
  expect(rates.display('li-term:member').status).toBe('available');
  expect(container.textContent).toContain('$');
});
it('updates the estimate when the amount changes', async () => {
  await act(async () => root.render(<Consumer amount={100000} />));
  const previous = rates.premium('li-term:member');
  await act(async () => root.render(<Consumer amount={200000} />));
  expect(rates.premium('li-term:member')).toBe(previous * 2);
  expect(quote).not.toHaveBeenCalled();
});
it('waits for a positive coverage amount', async () => {
  await act(async () => root.render(<Consumer amount={0} />));
  expect(rates.display('li-term:member').status).toBe('needs-information');
});
it('quotes displayed eligible products before any are added to the cart', async () => {
  await act(async () => root.render(<CoverageForm />));
  await act(async () => coverage.revealProducts());
  expect(coverage.selectedCoverageIds).toEqual([]);
  expect(quote).not.toHaveBeenCalled();
  expect(coverage.getRateDisplay('li-10yr', 'member').status).toBe('available');
  expect(coverage.getRateDisplay('li-term', 'member').status).toBe('available');
});
it('uses configured reference or hidden presentation without requesting a calculated rate', async () => {
  const source = structuredClone(freshStartSource());
  const policy = source.siteProducts.asce.catalog!.configurationValues.find(row => typeof row.value === 'object' && row.value !== null && 'praseConfigured' in row.value)!;
  policy.value = { version: 1, praseConfigured: false, quoteToolEnabled: false, coverageQuoteEnabled: false };
  installPrototypeLibrary(resolvePrototypeLibrary(data, 'asce', 'test:hidden', source));
  await act(async () => root.render(<Consumer />));
  expect(quote).not.toHaveBeenCalled();
  expect(rates.display('li-term:member').status).toBe('hidden');
  expect(container.textContent).not.toContain('Estimate unavailable');
});

it('honors explicit dummy-rate settings even when PRASE is unconfigured', async () => {
  const source = structuredClone(freshStartSource());
  const policy = source.siteProducts.asce.catalog!.configurationValues.find(row => typeof row.value === 'object' && row.value !== null && 'praseConfigured' in row.value)!;
  policy.value = { version: 1, praseConfigured: false, quoteToolEnabled: true, coverageQuoteEnabled: true };
  installPrototypeLibrary(resolvePrototypeLibrary(data, 'asce', 'test:dummy-only', source));
  await act(async () => root.render(<Consumer values={{}} />));
  expect(rates.display('li-term:member').status).toBe('available');
});
