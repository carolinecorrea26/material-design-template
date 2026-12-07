import { freshStartSource } from '../domain/freshStartCatalog';
import { readFileSync } from 'node:fs';
import { act, useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { prototypeRateRequest, usePrototypeRates } from './usePrototypeRates';
import { useCoverageState } from './useCoverageState';
import { ApplicationFormContext, type ApplicationFormValues } from './ApplicationFormContext';
import { getPrototypeLibrary, installPrototypeLibrary, resolvePrototypeLibrary, type PrototypeLibrary } from '../domain/prototypeLibrary';
import { candidateMockRatingService } from '../mock/client';
import EstimatedRate from '../components/coverage/EstimatedRate';
import { coverageStoryBaseValues } from '../components/coverage/coverageStoryScenarios';

const data = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')).data;
const response = (premiumCents = 12000) => ({ mode: 'mock', premiumCents, expiresAt: Date.now() + 60000, authority: 'Synthetic test rates' });
let root: Root, container: HTMLDivElement;
const quote = vi.spyOn(candidateMockRatingService, 'quote');
let rates: ReturnType<typeof usePrototypeRates>;
let coverage: ReturnType<typeof useCoverageState>;
function Consumer({ amount = 100000, values = coverageStoryBaseValues, productKey = 'li-term', previewLibrary }: { amount?: number; values?: ApplicationFormValues; productKey?: string; previewLibrary?: PrototypeLibrary }) {
  const current = usePrototypeRates([{ productKey, applicant: 'member', amount }], values, 'monthly', previewLibrary ? 'quote-tool' : 'coverage', previewLibrary);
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
  quote.mockReset().mockResolvedValue(response());
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); installPrototypeLibrary(null); quote.mockReset(); vi.unstubAllGlobals(); });
it('keeps monthly cart and preview requests independent of the saved annual payment frequency', () => {
  installPrototypeLibrary(resolvePrototypeLibrary(data, 'abe', 'test:split-billing'));
  expect(prototypeRateRequest('li-term', 'member', 100000, coverageStoryBaseValues, 'annual')?.payment).toEqual({ method: 'bill-me', frequency: 'annual' });
  const values = { ...coverageStoryBaseValues, 'payment-method:li-term': 'bill-me', 'payment-frequency:li-term': 'annually' };
  expect(prototypeRateRequest('li-term', 'member', 100000, values, 'monthly')?.payment).toEqual({ method: 'bank-account', frequency: 'monthly' });
  expect(prototypeRateRequest('li-term', 'member', 100000, values, 'selected')?.payment).toEqual({ method: 'bill-me', frequency: 'annual' });
});
it('shows loading rather than unavailable before the initial mock response', async () => {
  let complete!: (value: ReturnType<typeof response>) => void;
  quote.mockImplementation(() => new Promise(resolve => { complete = resolve; }));
  await act(async () => root.render(<Consumer />));
  expect(container.querySelector('[role="status"]')).not.toBeNull();
  expect(container.textContent).not.toContain('Estimate unavailable');
  await act(async () => complete(response()));
  expect(rates.display('li-term:member').status).toBe('available');
  expect(container.textContent).toContain('$');
});
it('calculates Theme preview estimates locally from its selected Site revision', async () => {
  const active = getPrototypeLibrary();
  const preview = resolvePrototypeLibrary(data, 'waepa', 'theme-preview');
  await act(async () => root.render(<Consumer productKey="li-group-term" previewLibrary={preview} />));
  expect(rates.display('li-group-term:member').status).toBe('available');
  expect(quote).not.toHaveBeenCalled();
  expect(getPrototypeLibrary()).toBe(active);
});
it('uses unavailable for an actual mock service failure', async () => {
  quote.mockRejectedValue(new Error('offline'));
  await act(async () => root.render(<Consumer />));
  expect(container.textContent).toContain('Estimate unavailable');
  expect(rates.display('li-term:member').status).toBe('unavailable');
});
it('keeps missing inputs separate from a failed request', async () => {
  await act(async () => root.render(<Consumer values={{ ...coverageStoryBaseValues, 'birth-date': '' }} />));
  expect(quote).not.toHaveBeenCalled();
  expect(rates.display('li-term:member').status).toBe('needs-information');
  expect(container.textContent).not.toContain('Estimate unavailable');
});
it('does not let a stale response replace the newer rate', async () => {
  const pending: Array<(value: ReturnType<typeof response>) => void> = [];
  quote.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
  await act(async () => root.render(<Consumer amount={100000} />));
  await act(async () => root.render(<Consumer amount={200000} />));
  expect(pending).toHaveLength(2);
  await act(async () => pending[1](response(24000)));
  const current = container.textContent;
  await act(async () => pending[0](response(12000)));
  expect(container.textContent).toBe(current);
  expect(rates.display('li-term:member').status).toBe('available');
});
it('quotes displayed eligible products before any are added to the cart', async () => {
  await act(async () => root.render(<CoverageForm />));
  await act(async () => coverage.revealProducts());
  expect(coverage.selectedCoverageIds).toEqual([]);
  const requested = quote.mock.calls.map(([request]) => request.productKey);
  expect(requested).toContain('li-term');
  expect(requested).toContain('li-10yr');
  expect(requested).not.toContain('li-50plus');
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
