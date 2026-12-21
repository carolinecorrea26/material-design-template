import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { ApplicationFormContext } from '../app/ApplicationFormContext';
import { ApplicationSessionProvider } from '../app/ApplicationSessionContext';
import ApplicationPageExample, { type ApplicationPageScenario } from '../dev/preview/ApplicationPageExample';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../domain/prototypeLibrary';
import { validateSharedCatalog } from '../persistence/sharedCatalog';
import Payment from './Payment';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';
vi.mock('../app/usePrototypeRates', () => ({ usePrototypeRates: () => ({ premium: () => 10, display: () => ({ status: 'available', amount: 10 }) }) }));
const catalog = validateSharedCatalog(readSharedCatalogFile());
const ascePayment: ApplicationPageScenario = {
  siteKey: 'asce',
  capability: 'standard',
  description: 'ASCE optional payment',
  values: {
    membership: 'yes', 'birth-date': '1990-01-01', 'state-province': 'PA', 'zip-postal-code': '19103',
    coverageSelections: ['li-term'], productApplicants: { 'li-term': ['member'] }, coverageAmounts: { 'li-term:member': 100000 },
  },
};
it('keeps ISI Trust Payment optional and locks Monthly when the applicant opts in', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const previousUrl = window.location.href;
  window.history.replaceState(null, '', '/payment?site=isitrust');
  installPrototypeLibrary(resolvePrototypeLibrary(catalog.data, 'isitrust', 'locked-monthly-payment'));
  const host = document.createElement('div'), root = createRoot(host);
  const save = vi.fn();
  document.body.append(host);
  try {
    await act(async () => root.render(<MemoryRouter><ApplicationSessionProvider>
      <ApplicationFormContext.Provider value={{
        values: { membership: 'akron-bar-association', 'birth-date': '1986-06-15', 'state-province': 'OH', coverageSelections: ['li-group-term'], productApplicants: { 'li-group-term': ['member'] }, coverageAmounts: { 'li-group-term:member': 50000 }, 'payment-frequency:all': 'quarterly' },
        setPageValues() {}, resetValues() {}, saveApplication: save,
      }}><Payment /></ApplicationFormContext.Provider>
    </ApplicationSessionProvider></MemoryRouter>));
    expect(host.querySelector('input[name="bank-routing-number"]')).toBeNull();
    await act(async () => host.querySelector<HTMLInputElement>('input[name="payment-information-opt-in"][value="yes"]')!.click());
    const methods = [...host.querySelectorAll<HTMLInputElement>('input[name="payment-method:all"]')];
    expect(methods.map(input => input.value).sort()).toEqual(['bank-account', 'bill-me']);
    expect(methods.some(input => input.checked)).toBe(false);
    expect(host.querySelector<HTMLInputElement>('input[name="payment-frequency:all"]')?.value).toBe('monthly');
    expect(host.querySelector<HTMLInputElement>('input[name="payment-frequency:all"]')?.disabled).toBe(true);
    expect(host.querySelector('input[name="bank-routing-number"]')).toBeNull();
    await act(async () => methods.find(input => input.value === 'bank-account')!.click());
    expect(host.querySelector('input[name="bank-routing-number"]')).not.toBeNull();
    await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(save).not.toHaveBeenCalled();
    expect(host.querySelector('input[name="bank-routing-number"]')?.getAttribute('aria-invalid')).toBe('true');
    await act(async () => host.querySelector<HTMLInputElement>('input[name="payment-method:all"][value="bill-me"]')!.click());
    expect(host.querySelector('input[name="bank-routing-number"]')).toBeNull();
    expect(host.querySelector<HTMLInputElement>('input[name="payment-frequency:all"]')?.value).toBe('monthly');
    await act(async () => host.querySelector<HTMLInputElement>('input[name="payment-information-opt-in"][value="no"]')!.click());
    await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ 'payment-information-opt-in': 'no' }), undefined);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    installPrototypeLibrary(null);
    window.history.replaceState(null, '', previousUrl);
    window.sessionStorage.clear();
    vi.unstubAllGlobals();
  }
});

it('preselects ASCE defaults, hides a member-only label, collects bank consent and proceeds to DocuSign', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const host = document.createElement('div'), root = createRoot(host); document.body.append(host);
  const set = async (name: string, text: string) => { const input = host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!; await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text); input.dispatchEvent(new Event('input', { bubbles: true })); }); };
  try {
    await act(async () => root.render(<MemoryRouter><ApplicationPageExample catalog={catalog} scenario={ascePayment}><Payment /></ApplicationPageExample></MemoryRouter>));
    expect(host.querySelector('input[name="bank-name-on-account"]')).toBeNull();
    await act(async () => host.querySelector<HTMLInputElement>('input[name="payment-information-opt-in"][value="yes"]')!.click());
    expect(host.querySelector<HTMLInputElement>('input[name="payment-method:li-term"][value="bank-account"]')?.checked).toBe(true);
    expect(host.querySelector<HTMLInputElement>('input[name="payment-frequency:li-term"]')?.value).toBe('monthly');
    expect(host.textContent).toContain('Ontario and Manitoba');
    expect(host.textContent).not.toMatch(/Authorize payment|Try declined payment/);
    expect([...host.querySelectorAll('[role="status"]')].some(element => /Your Spouse|Your Child|^Member$/.test(element.textContent ?? ''))).toBe(false);
    await set('bank-name-on-account', 'Jordan Morgan'); await set('bank-institution', 'Example Bank');
    await set('bank-routing-number', '021000021'); await set('bank-account-number', '000123456');
    await act(async () => host.querySelector<HTMLInputElement>('input[name="bank-authorization"]')!.click());
    await act(async () => [...host.querySelectorAll('button')].find(button => button.textContent === 'Next')!.click());
    expect(host.textContent).toContain('/docusign');
  } finally { await act(async () => root.unmount()); host.remove(); scroll.mockRestore(); vi.unstubAllGlobals(); }
});

it('allows ASCE to decline payment collection and continue to DocuSign without bank details', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const host = document.createElement('div'), root = createRoot(host); document.body.append(host);
  try {
    await act(async () => root.render(<MemoryRouter><ApplicationPageExample catalog={catalog} scenario={ascePayment}><Payment /></ApplicationPageExample></MemoryRouter>));
    await act(async () => host.querySelector<HTMLInputElement>('input[name="payment-information-opt-in"][value="no"]')!.click());
    expect(host.querySelector('input[name="bank-account-number"]')).toBeNull();
    await act(async () => [...host.querySelectorAll('button')].find(button => button.textContent === 'Next')!.click());
    expect(host.textContent).toContain('/docusign');
  } finally { await act(async () => root.unmount()); host.remove(); scroll.mockRestore(); vi.unstubAllGlobals(); }
});
