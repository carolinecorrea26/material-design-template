import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Routes, Route, useNavigate } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import QuoteCalculator from "../../app/workflows/QuoteCalculator";
import { ApplicationFormProvider, useApplicationForm } from "../../app/ApplicationFormContext";
import { ApplicationSessionProvider } from "../../app/ApplicationSessionContext";
import { applicationTimeoutKey, isApplicationSessionExpired } from "../../app/applicationTimeout";
import { applicationStorageKey } from "../../app/ApplicationFormContext";
import Eligibility from "../../pages/Eligibility";
import Coverage from "../../pages/Coverage";
import Contact from "../../pages/Contact";
import Membership from "../../pages/Membership";
import { prototypeCatalogData, validateSharedCatalog } from "../../persistence/sharedCatalog";
import { installPrototypeLibrary, resolvePrototypeLibrary, getPrototypeLibrary } from "../../domain/prototypeLibrary";
import { getSurfaceField } from "../../config/fields/storedSurfaces";
import { resolveMappedFields } from "../../domain/requirementFields";
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';

const catalogData = prototypeCatalogData(validateSharedCatalog(readSharedCatalogFile()));
let root: Root | undefined;
let container: HTMLDivElement;
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined; container?.remove(); installPrototypeLibrary(null); vi.useRealTimers(); vi.unstubAllGlobals(); window.sessionStorage.clear();
});
function Navigation() {
  const navigate = useNavigate(), { values } = useApplicationForm();
  return <><button onClick={() => navigate('/eligibility')}>Inspect Eligibility</button><button onClick={() => navigate('/coverage')}>Inspect Coverage</button><button onClick={() => navigate('/contact')}>Inspect Contact</button><output data-application-values>{JSON.stringify(values)}</output></>;
}
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.trim() === text)!;
function labeledInput(label: string) {
  const element = [...document.querySelectorAll<HTMLLabelElement>('label')].find(element => element.textContent?.toLowerCase().includes(label.toLowerCase()));
  const input = element?.htmlFor ? document.getElementById(element.htmlFor) : element?.closest('.MuiFormControl-root')?.querySelector('input');
  if (!(input instanceof HTMLInputElement)) throw new Error(`Missing input: ${label}`);
  return input;
}
async function type(input: HTMLInputElement, value: string) {
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
}
const radio = (field: string, label: string) => [...document.querySelectorAll<HTMLElement>(`[role="radiogroup"][aria-labelledby="${field}-label"] label.SelectionGroup-root`)].find(option => option.textContent?.trim() === label)!;
const currentValues = () => JSON.parse(document.querySelector('[data-application-values]')!.textContent!);

it.each([
  { collectEligibility: false, oldSurface: false },
  { collectEligibility: true, oldSurface: false },
  { collectEligibility: false, oldSurface: true },
  { collectEligibility: true, oldSurface: true },
])('collects and carries tobacco with collectEligibility=$collectEligibility oldSurface=$oldSurface', async ({ collectEligibility, oldSurface }) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
  window.history.replaceState(null, '', '/?site=asce');
  sessionStorage.setItem(applicationTimeoutKey('asce'), String(Date.now() - 1000));
  sessionStorage.setItem(applicationStorageKey('asce'), JSON.stringify({ 'first-name': 'Previous applicant', email: 'previous@example.test' }));
  const data = structuredClone(catalogData);
  if (oldSurface) {
    const surfaces = data.configurationValues.find(row => row.configurationKey === 'field-surfaces' && row.scope === 'global')!.value as { quoteInputs: { fields: Array<{ fieldKey: string }> } };
    surfaces.quoteInputs.fields = surfaces.quoteInputs.fields.filter(field => !['tobacco-last-used', 'tobacco-products'].includes(field.fieldKey));
  }
  const library = resolvePrototypeLibrary(data, 'asce', 'test:tobacco');
  library.client.features = { ...library.client.features, homeLandingNotice: true };
  library.content.home.landingNotice = { title: 'Home entry notice', text: 'Displayed on direct Home entry.' };
  expect(library.fieldSurfaces.quoteInputs.mapping.fields.map(field => field.id)).toEqual(expect.arrayContaining(['tobacco-last-used', 'tobacco-products']));
  installPrototypeLibrary(library);
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  await act(async () => root!.render(<ApplicationFormProvider><ApplicationSessionProvider><MemoryRouter initialEntries={['/quote']}><Navigation /><Routes>
    <Route path="/quote" element={<QuoteCalculator open onClose={() => {}} collectEligibility={collectEligibility} initialEligibility={{ birthday: '1990-01-15', zipCode: '10001', state: 'NY', gender: 'female' }} />} />
    <Route path="/membership" element={<Membership />} />
    <Route path="/coverage" element={<Coverage />} />
  </Routes></MemoryRouter></ApplicationSessionProvider></ApplicationFormProvider>));
  const category = document.querySelector<HTMLInputElement>('input[name="coverage-categories"][value="LI"]');
  if (category) await act(async () => category.click());
  expect(document.querySelector('input[name="gender"]')).toBeNull();
  await act(async () => radio('smoker', 'No').click());
  expect(document.body.textContent).not.toContain('Last Used');
  await act(async () => radio('smoker', 'Yes').click());
  expect(document.body.textContent).toContain('Last Used');
  await act(async () => button('See my quote').click());
  expect(document.body.textContent).toContain('Last Used is required.');
  expect(document.body.textContent).toContain('Select at least one option.');
  await type(labeledInput('Last Used'), '01152020');
  const products = document.querySelector<HTMLElement>('[aria-labelledby="tobacco-products-label"]')!;
  await act(async () => products.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
  expect([...document.querySelectorAll<HTMLElement>('[role="option"]')].map(element => element.textContent?.trim())).toEqual(
    resolveMappedFields({ component: "quote-calculator" }, { siteId: "asce" }).find(field => field.id === "tobacco-products")!.options!.map(option => option.label),
  );
  const option = document.querySelector<HTMLElement>('[role="option"]')!;
  const optionLabel = option.textContent!;
  await act(async () => option.click());
  await act(async () => button('See my quote').click());
  await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
  const select = document.querySelector<HTMLInputElement>('input[name="li-term-selection"]')!;
  expect(select).not.toBeNull();
  await act(async () => select.click());
  await act(async () => button('Apply for coverage').click());
  expect(container.querySelector('#membership-form')).not.toBeNull();
  expect(document.querySelector('#landing-notice-title')).toBeNull();
  expect(isApplicationSessionExpired('asce')).toBe(false);
  expect(currentValues()['first-name']).toBeUndefined();
  expect(currentValues().email).toBeUndefined();
  expect(currentValues()['tobacco-last-used']).toBe('2020-01-15');
  expect(currentValues()['tobacco-products']).toHaveLength(1);
  await act(async () => button('Inspect Coverage').click());
  expect(labeledInput('Last Used').value).toBe('01/15/2020');
  expect(document.body.textContent).toContain(optionLabel);
}, 120000);

it.each([
  { site: 'asce', product: 'li-term', radios: { smoker: 'No' }, inputs: {} },
  { site: 'asce', product: 'di-ltd', radios: {}, inputs: { 'average-monthly-income': '9000', 'hours-worked-per-week': '45' } },
  { site: 'asce', product: 'di-ltd', radios: {}, inputs: { 'average-monthly-income': '30000', 'hours-worked-per-week': '30' } },
  { site: 'asce', product: 'li-add', radios: {}, inputs: {} },
  { site: 'abe', product: 'oo-professional', radios: {}, inputs: { 'hours-worked-per-week': '45', 'monthly-business-expenses': '4000', 'business-expense-responsibility': '75' } },
  { site: 'avmalifetrust', product: 'li-group-term', radios: { smoker: 'No' }, inputs: {} },
])("pre-fills $site/$product quote answers (case %$) in the actual application controls", async ({ site, product, radios, inputs }) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
  window.history.replaceState(null, '', `/?site=${site}`);
  installPrototypeLibrary(resolvePrototypeLibrary(structuredClone(catalogData), site, 'test:quote-prefill'));
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  await act(async () => root!.render(<ApplicationFormProvider><ApplicationSessionProvider><MemoryRouter initialEntries={['/quote']}><Navigation /><Routes>
    <Route path="/quote" element={<QuoteCalculator open onClose={() => {}} collectEligibility />} />
    <Route path="/membership" element={<Membership />} />
    <Route path="/eligibility" element={<Eligibility />} /><Route path="/coverage" element={<Coverage />} /><Route path="/contact" element={<Contact />} />
  </Routes></MemoryRouter></ApplicationSessionProvider></ApplicationFormProvider>));
  await type(labeledInput(getSurfaceField('quoteInputs', 'birth-date')!.label), '01151990');
  await type(labeledInput(getSurfaceField('quoteInputs', 'zip-postal-code')!.label), '10001');
  const gender = document.querySelector<HTMLInputElement>('input[name="qc-gender"][value="female"]')!;
  const firstCategory = document.querySelector('input[name="coverage-categories"]');
  if (firstCategory) expect(gender.compareDocumentPosition(firstCategory) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await act(async () => gender.click());
  const category = getPrototypeLibrary()!.products.find(item => item.id === product)!.categoryId;
  const categoryInput = document.querySelector<HTMLInputElement>(`input[name="coverage-categories"][value="${category}"]`);
  if (categoryInput) await act(async () => categoryInput.click());
  expect(document.querySelector('input[name="gender"]')).toBeNull();
  for (const [field, choice] of Object.entries(radios)) {
    if (choice) await act(async () => radio(field, choice).click());
  }
  if (inputs['average-monthly-income'] === '30000') {
    await act(async () => button('See my quote').click());
    expect(document.querySelector('input[name="di-ltd-selection"]')).toBeNull();
    expect(labeledInput(getSurfaceField('quoteInputs', 'average-monthly-income')!.label).getAttribute('aria-invalid')).toBe('true');
    expect(labeledInput(getSurfaceField('quoteInputs', 'hours-worked-per-week')!.label).getAttribute('aria-invalid')).toBe('true');
  }
  for (const [field, value] of Object.entries(inputs)) {
    if (value) await type(labeledInput(getSurfaceField('quoteInputs', field)!.label), value);
  }
  if (product === 'li-add') expect(button('See my quote')).toBeUndefined();
  else await act(async () => button('See my quote').click());
  await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
  if (site === 'abe') expect(document.querySelector('input[name="firm-member-count"]')).toBeNull();
  if (site === 'avmalifetrust') expect(document.querySelector('input[name="hours-worked-per-week"]')).toBeNull();
  const select = document.querySelector<HTMLInputElement>(`input[type="checkbox"][name="${product}-selection"]`);
  expect(select).not.toBeNull();
  expect(select!.disabled).toBe(false);
  const capped = product === 'di-ltd' && inputs['average-monthly-income'] === '30000';
  if (capped) {
    await act(async () => document.getElementById('di-ltd-member-amount')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
    const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(Math.max(...options.map(option => Number(option.textContent?.replace(/[^0-9]/g, ''))))).toBe(8550);
    await act(async () => options.find(option => option.textContent?.trim() === '$8,550')!.click());
  }
  await act(async () => select!.click());
  await act(async () => button('Apply for coverage').click());
  expect(currentValues()).toMatchObject({ 'birth-date': '1990-01-15', 'zip-postal-code': '10001', 'state-province': 'NY', gender: 'female', ...inputs, ...Object.fromEntries(Object.entries(radios).filter(([, value]) => value).map(([field, value]) => [field, value!.toLowerCase()])), coverageSelections: [product], productApplicants: { [product]: ['member'] } });
  await act(async () => button('Inspect Eligibility').click());
  expect(labeledInput('Date of birth').value).toBe('01/15/1990');
  expect(labeledInput('ZIP').value).toBe('10001');
  expect(document.querySelector<HTMLInputElement>('input[name="state-province"]')?.value).toBe('New York');
  expect(radio('gender', 'Female').querySelector<HTMLInputElement>('input')?.checked).toBe(true);
  await act(async () => button('Inspect Coverage').click());
  expect(document.querySelector('input[name="gender"]')).toBeNull();
  for (const [field, choice] of Object.entries(radios)) {
    if (choice) expect(radio(field, choice).querySelector<HTMLInputElement>('input[type="radio"]')?.checked).toBe(true);
  }
  for (const [field, value] of Object.entries(inputs)) {
    if (value) expect(labeledInput(getSurfaceField('quoteInputs', field)!.label).value.replace(/[^0-9]/g, '')).toBe(value);
  }
  if (site === 'abe') expect(currentValues()['firm-member-count']).toBeUndefined();
  expect(currentValues().coverageAmounts[`${product}:member`]).toBeGreaterThan(0);
  if (capped) expect(currentValues().coverageAmounts['di-ltd:member']).toBe(8550);
  await act(async () => button('Inspect Contact').click());
  expect(labeledInput('ZIP').value).toBe('10001');
  expect(document.querySelector<HTMLInputElement>('input[name="state"]')?.value).toBe('New York');
}, 120000);

it('offers member riders, prices them, and restores them on Coverage after Apply (CHG-002)', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
  window.history.replaceState(null, '', '/?site=asce');
  installPrototypeLibrary(resolvePrototypeLibrary(structuredClone(catalogData), 'asce', 'test:quote-riders'));
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  const close = vi.fn();
  const renderQuote = (open: boolean) => act(async () => root!.render(<ApplicationFormProvider><ApplicationSessionProvider><MemoryRouter initialEntries={['/quote']}><Navigation /><Routes>
    <Route path="/quote" element={<QuoteCalculator open={open} onClose={close} initialEligibility={{ birthday: '1990-01-15', zipCode: '10001', state: 'NY', gender: 'female' }} />} />
    <Route path="/membership" element={<Membership />} />
    <Route path="/coverage" element={<Coverage />} />
  </Routes></MemoryRouter></ApplicationSessionProvider></ApplicationFormProvider>));
  await renderQuote(true);
  const category = document.querySelector<HTMLInputElement>('input[name="coverage-categories"][value="LI"]');
  if (category) await act(async () => category.click());
  expect(document.querySelector('input[name="gender"]')).toBeNull();
  await act(async () => radio('smoker', 'No').click());
  await act(async () => button('See my quote').click());
  await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
  await act(async () => document.querySelector<HTMLInputElement>('input[name="li-term-selection"]')!.click());
  const rider = document.querySelector<HTMLInputElement>('input[name="li-term-cir-member-selected"]')!;
  expect(rider).not.toBeNull();
  const riderCopy = rider.closest('[data-analytics-field]')!.textContent;
  expect(riderCopy).toContain('The Chronic Illness Rider starts with a life coverage amount of $100,000.');
  expect(rider.disabled).toBe(true);
  await act(async () => document.getElementById("li-term-member-amount")!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
  await act(async () => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(option => option.textContent?.trim() === '$100,000')!.click());
  expect(rider.disabled).toBe(false);
  expect(document.querySelector('input[name="li-term-spouse-cir-selected"]')).toBeNull();
  const totalBefore = document.body.textContent;
  await act(async () => document.querySelector<HTMLInputElement>('input[name="li-term-cir-member-selected"]')!.click());
  expect(document.querySelector<HTMLInputElement>('input[name="li-term-cir-member-selected"]')?.checked).toBe(true);
  const amount = document.getElementById("li-term-cir-member-amount") ?? document.querySelector<HTMLElement>('[role="combobox"][aria-labelledby~="li-term-cir-member-amount-label"]')!;
  await act(async () => amount.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
  expect([...document.querySelectorAll<HTMLElement>('[role="option"]')].map(option => option.textContent?.trim()).filter(label => label?.startsWith('$'))).toEqual(expect.arrayContaining(['$50,000', '$100,000']));
  await act(async () => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(option => option.textContent?.trim() === '$100,000')!.click());
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  expect(document.body.textContent).not.toBe(totalBefore);
  await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label="Close drawer"]')!.click());
  expect(close).toHaveBeenCalledOnce();
  await renderQuote(false);
  await act(async () => { await vi.advanceTimersByTimeAsync(500); });
  expect(document.querySelector('input[name="li-term-selection"]')).toBeNull();
  await renderQuote(true);
  expect(document.querySelector('input[name="gender"]')).toBeNull();
  expect(document.querySelector<HTMLInputElement>('input[name="li-term-selection"]')?.checked).toBe(true);
  expect(document.querySelector<HTMLInputElement>('input[name="li-term-cir-member-selected"]')?.checked).toBe(true);
  await act(async () => button('Apply for coverage').click());
  expect(currentValues().coverageRiders).toEqual({ 'li-term:cir:member': true });
  expect(currentValues().coverageRiderAmounts).toEqual({ 'li-term:cir:member': 100000 });
  await act(async () => button('Inspect Coverage').click());
  await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
  expect(currentValues().coverageRiders).toEqual({ 'li-term:cir:member': true });
  expect(document.querySelector<HTMLInputElement>('input[name="li-term:cir:member-selected"]')?.checked).toBe(true);
}, 120000);

it("requires a current product selection before Apply from the quote drawer", async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
  window.history.replaceState(null, '', '/?site=asce');
  installPrototypeLibrary(resolvePrototypeLibrary(structuredClone(catalogData), 'asce', 'test:quote-apply'));
  const onClose = vi.fn();
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  await act(async () => root!.render(<ApplicationFormProvider><ApplicationSessionProvider><MemoryRouter initialEntries={['/quote']}><Navigation /><Routes>
    <Route path="/quote" element={<QuoteCalculator open onClose={onClose} initialEligibility={{ birthday: '1990-01-15', zipCode: '10001', state: 'NY', gender: 'female' }} />} />
    <Route path="/membership" element={<Membership />} />
  </Routes></MemoryRouter></ApplicationSessionProvider></ApplicationFormProvider>));
  const category = document.querySelector<HTMLInputElement>('input[name="coverage-categories"][value="LI"]');
  if (category) await act(async () => category.click());
  expect(document.querySelector('input[name="gender"]')).toBeNull();
  await act(async () => radio('smoker', 'No').click());
  await act(async () => button('See my quote').click());
  const accident = document.querySelector<HTMLInputElement>('input[name="coverage-categories"][value="AD"]')!;
  await act(async () => accident.click());
  expect(button('See my quote')).toBeUndefined();
  expect(document.querySelector('input[name="li-add-selection"]')).not.toBeNull();
  await act(async () => accident.click());
  expect(button('See my quote')).toBeUndefined();
  await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
  await act(async () => button('Apply for coverage').click());
  expect(document.body.textContent).toContain('Please select at least one coverage to continue.');
  expect(onClose).not.toHaveBeenCalled();
  expect(currentValues().coverageSelections).toBeUndefined();
  await act(async () => document.querySelector<HTMLInputElement>('input[name="li-term-selection"]')!.click());
  await act(async () => button('Apply for coverage').click());
  expect(onClose).toHaveBeenCalledOnce();
  expect(currentValues().coverageSelections).toEqual(['li-term']);
}, 120000);

it("does not require application self-employment answers before quote selection and handoff", async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
  window.history.replaceState(null, '', '/?site=asce');
  installPrototypeLibrary(resolvePrototypeLibrary(structuredClone(catalogData), 'asce', 'test:quote-revalidation'));
  const onClose = vi.fn();
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  await act(async () => root!.render(<ApplicationFormProvider><ApplicationSessionProvider><MemoryRouter initialEntries={['/quote']}><Navigation /><Routes>
    <Route path="/quote" element={<QuoteCalculator open onClose={onClose} initialEligibility={{ birthday: '1990-01-15', zipCode: '10001', state: 'NY', gender: 'female' }} />} />
    <Route path="/membership" element={<Membership />} />
  </Routes></MemoryRouter></ApplicationSessionProvider></ApplicationFormProvider>));
  await act(async () => document.querySelector<HTMLInputElement>('input[name="coverage-categories"][value="DI"]')!.click());
  expect(document.querySelector('input[name="gender"]')).toBeNull();
  await type(labeledInput(getSurfaceField('quoteInputs', 'average-monthly-income')!.label), '9000');
  await type(labeledInput(getSurfaceField('quoteInputs', 'hours-worked-per-week')!.label), '45');
  await act(async () => button('See my quote').click());
  await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
  const select = document.querySelector<HTMLInputElement>('input[name="di-ltd-selection"]')!;
  expect(select.disabled).toBe(false);
  await act(async () => select.click());
  expect(document.querySelector('[aria-labelledby="self-employed-under-one-year-label"]')).toBeNull();
  expect(document.querySelector('input[name="years-self-employed"]')).toBeNull();
  await act(async () => button('Apply for coverage').click());
  expect(currentValues()['self-employed-under-one-year']).toBeUndefined();
  expect(currentValues().coverageSelections).toEqual(['di-ltd']);
  expect(Number(currentValues().coverageAmounts['di-ltd:member'])).toBeGreaterThan(0);
}, 120000);
