import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import Eligibility from './Eligibility';
import { buildGlobalTemplate, type EligibilityExampleConfiguration } from '../dev/storybook/globalTemplate';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../domain/prototypeLibrary';
import { validateSharedCatalog } from '../persistence/sharedCatalog';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';
const form = vi.hoisted(() => ({ values: {} as Record<string, unknown>, setPageValues: vi.fn(), saveApplication: vi.fn(async () => null) }));
vi.mock('../app/ApplicationFormContext', () => ({ useApplicationForm: () => form }));
vi.mock('../app/ApplicationSessionContext', () => ({ useApplicationSession: () => ({ reviewSubmitted: false, markReviewSubmitted: vi.fn() }) }));
vi.mock('../app/SinglePageFlowContext', () => ({ useSinglePageFlow: () => null }));
const catalog = validateSharedCatalog(readSharedCatalogFile());
let root: Root | undefined, container: HTMLDivElement;
afterEach(async () => { if (root) await act(async () => root!.unmount()); root = undefined; container?.remove(); installPrototypeLibrary(null); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
const child = { 'child-first-name': 'Avery', 'child-last-name': 'Rivera', 'child-birth-date': '2015-05-14', 'child-gender': 'female', 'child-full-time-student': '' };
it.each([
  ['details', {}, [child], true],
  ['maximum', { childMaximum: 1 }, [{ ...child, 'child-full-time-student': 'yes' }, { ...child, 'child-full-time-student': 'yes' }], true],
  ['notice only', { childMode: 'notice-only' }, [child], false],
] as const)('uses current collection policy on Next: %s', async (_name, configuration, children, blocked) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  installPrototypeLibrary(buildGlobalTemplate(catalog, 'standard', undefined, configuration as EligibilityExampleConfiguration));
  form.values = { gender: 'female', membership: 'yes', 'first-name': 'Jordan', 'last-name': 'Rivera', 'birth-date': '1990-01-15', 'zip-postal-code': '10001', 'state-province': 'NY', dependents: ['child'], children };
  form.setPageValues.mockImplementation(patch => Object.assign(form.values, patch));
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  await act(async () => root!.render(<MemoryRouter><Eligibility /></MemoryRouter>));
  expect(container.querySelector<HTMLButtonElement>('button[type="submit"]:not([aria-hidden="true"])')?.disabled).toBe(false);
  await act(async () => container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  expect(container.textContent?.includes('Please review the Child entries.')).toBe(blocked);
  expect(form.saveApplication).toHaveBeenCalledTimes(blocked ? 0 : 1);
});

it('blocks an applicant with no eligible products using the resolved Site contact', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const library = buildGlobalTemplate(catalog, 'standard', undefined, { tpaMode: 'none' });
  installPrototypeLibrary(library);
  form.values = { gender: 'female', membership: 'yes', 'first-name': 'Jordan', 'last-name': 'Rivera', 'birth-date': '1910-01-15', 'zip-postal-code': '10001', 'state-province': 'NY', dependents: [] };
  form.setPageValues.mockImplementation(patch => Object.assign(form.values, patch));
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  await act(async () => root!.render(<MemoryRouter><Eligibility /></MemoryRouter>));
  await act(async () => container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  expect(container.textContent).toContain('Unfortunately, you are not eligible for any products. For questions, contact:');
  expect(container.textContent).toContain(library.client.branding.name);
  expect(container.textContent).toContain(library.client.support.email);
  expect(form.saveApplication).not.toHaveBeenCalled();
});

it.each([['10001', 'NY', true], ['19103', 'PA', false]])('uses the standard Eligibility barrier for ISI Trust with ZIP %s', async (zip, state, blocked) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  window.history.replaceState(null, '', '/eligibility?site=isitrust');
  const library = resolvePrototypeLibrary(catalog.data, 'isitrust', 'isi-residency');
  installPrototypeLibrary(library);
  form.values = { gender: 'female', membership: 'akron-bar-association', 'birth-date': '1990-01-15', 'zip-postal-code': zip, 'state-province': state, dependents: [] };
  form.setPageValues.mockImplementation(patch => Object.assign(form.values, patch));
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  try {
    await act(async () => root!.render(<MemoryRouter><Eligibility /></MemoryRouter>));
    await act(async () => container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(container.textContent?.includes('Unfortunately, you are not eligible for any products.')).toBe(blocked);
    expect(form.saveApplication).toHaveBeenCalledTimes(blocked ? 0 : 1);
  } finally {
    window.history.replaceState(null, '', '/');
  }
});

it('requires member and participating spouse gender before Coverage', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  installPrototypeLibrary(resolvePrototypeLibrary(catalog.data, 'asce', 'asce-gender'));
  form.values = {
    membership: 'yes', 'birth-date': '1990-01-15', 'zip-postal-code': '10001', 'state-province': 'NY',
    dependents: ['spouse'], 'spouse-membership': 'no', 'spouse-first-name': 'Casey', 'spouse-last-name': 'Morgan', 'spouse-birth-date': '1992-05-01',
  };
  form.setPageValues.mockImplementation(patch => Object.assign(form.values, patch));
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  await act(async () => root!.render(<MemoryRouter><Eligibility /></MemoryRouter>));
  await act(async () => container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  for (const id of ['gender', 'spouse-gender']) {
    expect(container.querySelector(`[data-analytics-field="${id}"]`)?.textContent).toContain('Gender is required.');
  }
  expect(form.saveApplication).not.toHaveBeenCalled();
});
