import { readFileSync } from 'node:fs';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Coverage from './Coverage';
import CoveragePageExample, { coveragePageScenarios, type CoveragePageScenario } from '../../.storybook/coveragePageExample';
import { ApplicationSessionProvider } from '../app/ApplicationSessionContext';
import { ApplicationFormContext, type ApplicationFormValues } from '../app/ApplicationFormContext';
import type { SharedCatalog } from '../persistence/sharedCatalog';
import { getPrototypeLibrary, installPrototypeLibrary, resolvePrototypeLibrary } from '../domain/prototypeLibrary';
import { coverageLinkUnavailableMessage } from '../content/interactionLabels';
import { requirementText } from '../domain/requirementContent';
import { coverageStoryBaseValues } from '../components/coverage/coverageStoryScenarios';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

const catalog = readSharedCatalogFile() as SharedCatalog;
let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  Element.prototype.scrollIntoView = vi.fn();
  vi.useFakeTimers();
  window.history.replaceState(null, '', '/');
  window.sessionStorage.clear();
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); installPrototypeLibrary(null); container.remove(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); window.sessionStorage.clear(); });
async function render(scenario: CoveragePageScenario) {
  await act(async () => root.render(<MemoryRouter initialEntries={['/coverage']}><ApplicationSessionProvider><CoveragePageExample catalog={catalog} scenario={scenario}><Coverage /></CoveragePageExample></ApplicationSessionProvider></MemoryRouter>));
}
async function click(label: string, scope: ParentNode = container) {
  const button = [...scope.querySelectorAll('button')].find(button => button.textContent?.trim() === label);
  expect(button, `Missing ${label}; page: ${container.textContent}`).toBeDefined();
  await act(async () => button!.click());
}
async function settle(ms = 1600) { await act(async () => vi.advanceTimersByTimeAsync(ms)); }

it('unlocks the AVMA Basic Protection Package at $1,000 of existing monthly disability coverage', async () => {
  window.history.replaceState(null, '', '/coverage?site=avmalifetrust&category=di&prods=G-14884-8');
  installPrototypeLibrary(resolvePrototypeLibrary(catalog.data, 'avmalifetrust', 'avma-package-page'));
  function PackagePage() {
    const [values, setValues] = useState<ApplicationFormValues>({
      membership: 'yes', 'birth-date': '1990-01-15', 'state-province': 'NY', 'zip-postal-code': '10001',
      gender: 'female', 'hours-worked-per-week': '40', 'average-monthly-income': '8000', selectedCategoryChips: ['DI'],
    });
    return <ApplicationFormContext.Provider value={{
      values, setPageValues: patch => setValues(previous => ({ ...previous, ...patch })), resetValues: () => setValues({}),
    }}><Coverage /><output data-package-values>{JSON.stringify(values)}</output></ApplicationFormContext.Provider>;
  }
  await act(async () => root.render(<MemoryRouter initialEntries={['/coverage']}><ApplicationSessionProvider><PackagePage /></ApplicationSessionProvider></MemoryRouter>));
  await click('See my coverage options');
  await settle();
  const selection = container.querySelector<HTMLInputElement>('input[name="di-basic-protection:member-selected"]')!;
  expect(selection.disabled).toBe(true);
  expect(container.textContent).toContain('$1,000');
  expect(container.querySelector('[name="di-basic-protection:member-amount"]')).toBeNull();
  const existing = container.querySelector<HTMLInputElement>('input[name="existing-disability-monthly-benefit"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(existing, '1000');
    existing.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(selection.disabled).toBe(false);
  await act(async () => selection.click());
  const values = JSON.parse(container.querySelector('[data-package-values]')!.textContent!);
  expect(values.coverageSelections).toContain('di-basic-protection');
  expect(values.coverageAmounts?.['di-basic-protection:member']).toBeUndefined();
});

it.each(['applyForAdditional', 'applyForTotal'] as const)('uses the configured %s message without changing the selected benefit', async increaseNote => {
  await render({ ...coveragePageScenarios.dependentOnly, coverage: { increaseNote } });
  await settle();
  expect(container.textContent).toContain(requirementText(increaseNote === 'applyForTotal' ? 'coverage.increase.total-note' : 'coverage.increase.additional-note'));
  const amount = container.querySelector<HTMLInputElement>('input[name="li-term:spouse-amount"]');
  expect(amount?.value).toBe('$100,000');
});

it('renders the empty entry notice and restores the previous entry scope on unmount', async () => {
  window.sessionStorage.setItem('coverage-category-scope:ama', 'LI');
  await render(coveragePageScenarios.emptyEntry);
  expect(container.textContent).toContain(coverageLinkUnavailableMessage);
  await act(async () => root.unmount());
  expect(window.sessionStorage.getItem('coverage-category-scope:ama')).toBe('LI');
  expect(getPrototypeLibrary()).toBeNull();
  root = createRoot(container);
});
it('removes unavailable saved selections without removing the permitted product', async () => {
  await render(coveragePageScenarios.restrictedEntry);
  expect(container.textContent).toContain('Some previously selected coverage is not available through this link');
  await click('Remove unavailable selections');
  expect(container.textContent).not.toContain('Some previously selected coverage is not available through this link');
  await settle();
  expect(container.querySelectorAll('input[type="checkbox"]:checked').length).toBeGreaterThan(0);
});
it('runs whole-page validation before allowing navigation', async () => {
  await render(coveragePageScenarios.interactive);
  await click('Next'); await settle();
  expect(container.textContent).not.toContain('Coverage completed.');
  expect(container.textContent).toContain('Please select at least one coverage to continue.');
  expect(container.querySelector('#coverage-form')).not.toBeNull();
});

it('hides residency-excluded products while displaying eligible products', async () => {
  await render({ ...coveragePageScenarios.interactive, categories: ['LI', 'AD'], values: { 'state-province': 'FL', 'zip-postal-code': '33101' } });
  await click('See my coverage options');
  await settle();
  expect(container.querySelector('input[name="li-term:member-selected"]')).not.toBeNull();
  expect(container.querySelector('input[name="li-add:member-selected"]')).toBeNull();
  expect(container.textContent).not.toContain('Unfortunately, you are not eligible for any products');
});

it('shows the standard page error when coverage answers exclude the last offered product', async () => {
  await render({ ...coveragePageScenarios.interactive, categories: ['DI'], entryScope: { category: 'DI' }, values: { 'hours-worked-per-week': '15' } });
  await click('See my coverage options');
  await settle();
  expect(container.querySelector('[role="alert"]')?.textContent).toContain('Unfortunately, you are not eligible for any products');
  expect(container.querySelector('input[name="di-ltd:member-selected"]')).toBeNull();
  expect(container.querySelector('input[name="hours-worked-per-week"]')).not.toBeNull();
});
it('opens the dependent-only confirmation through Next, cancels and then continues', async () => {
  await render(coveragePageScenarios.dependentOnly);
  await settle();
  await click('Next'); await settle();
  expect(document.querySelector('[role="alertdialog"]')?.textContent, document.body.textContent ?? '').toContain('To apply for dependent coverage, the member must be insured with this group coverage.');
  await click('Cancel', document); await settle(300);
  expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  expect(container.textContent).not.toContain('Coverage completed.');
  await click('Next'); await settle();
  await click('Continue', document); await settle(10000);
  expect(container.textContent).toContain('Coverage completed.');
});
it('opens the saved reference rates from the complete page', async () => {
  await render(coveragePageScenarios.referenceRates);
  await click('See my coverage options'); await settle();
  await click('View rate table');
  expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  expect(document.body.textContent).toContain('Reference rates. Your actual premium');
});
it('shows the shared category icon in the Coverage selector and revealed product heading', async () => {
  window.history.replaceState(null, '', '/coverage?site=asce');
  installPrototypeLibrary(resolvePrototypeLibrary(catalog.data, 'asce', 'coverage-category-icons'));
  function CoveragePage() {
    const [values, setValues] = useState<ApplicationFormValues>(coverageStoryBaseValues);
    return <ApplicationFormContext.Provider value={{
      values, setPageValues: patch => setValues(previous => ({ ...previous, ...patch })), resetValues: () => setValues({}),
    }}><Coverage /></ApplicationFormContext.Provider>;
  }
  await act(async () => root.render(<MemoryRouter initialEntries={['/coverage?site=asce']}><ApplicationSessionProvider><CoveragePage /></ApplicationSessionProvider></MemoryRouter>));
  const accidentIcon = '[data-testid="PersonalInjuryRoundedIcon"]';
  const category = container.querySelector<HTMLInputElement>('input[name="coverage-categories"][value="AD"]');
  expect(category?.closest('label')?.querySelector(accidentIcon), container.textContent ?? '').toBeTruthy();
  await act(async () => category!.click());
  await settle();
  const accidentHeading = [...container.querySelectorAll('h2,h3,h4')]
    .find(heading => heading.parentElement?.querySelector(`:scope > ${accidentIcon}`));
  expect(accidentHeading, container.textContent ?? '').toBeDefined();
});
it('uses projected question participation when switching from AD&D to Disability', async () => {
  await render(coveragePageScenarios.interactive);
  async function selectCategory(id: 'AD' | 'DI') {
    const input = container.querySelector<HTMLInputElement>(`input[name="coverage-categories"][value="${id}"]`);
    expect(input, `Missing category ${id}`).not.toBeNull();
    await act(async () => input!.click());
  }
  await selectCategory('AD'); await settle();
  expect([...container.querySelectorAll('button')].some(button => button.textContent?.includes('See my coverage options'))).toBe(false);
  expect(container.textContent).not.toContain('Gender');
  expect(container.textContent).toContain('Add coverage');
  await selectCategory('DI'); await settle();
  expect([...container.querySelectorAll('button')].some(button => button.textContent?.includes('See my coverage options'))).toBe(true);
  expect(container.querySelector('[name="hours-worked-per-week"]')).not.toBeNull();
});
it('preselects base coverage after reveal and preserves the applicant’s subsequent removal', async () => {
  await render(coveragePageScenarios.preselected);
  await click('See my coverage options'); await settle();
  const selected = [...container.querySelectorAll<HTMLInputElement>('input[name$="-selected"]')].filter(input => input.checked);
  expect(selected).toHaveLength(5);
  const first = selected[0], name = first.name;
  await act(async () => first.click()); await settle();
  expect(container.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.checked).toBe(false);
  expect([...container.querySelectorAll<HTMLInputElement>('input[name$="-selected"]')].filter(input => input.checked)).toHaveLength(4);
});
it('continues a child-only application supported by verified existing member Life', async () => {
  await render(coveragePageScenarios.existingDependent); await settle();
  await click('Next'); await settle();
  expect(document.querySelector('[role="alertdialog"]')).not.toBeNull();
  await click('Continue', document); await settle(10000);
  expect(container.textContent).toContain('Coverage completed.');
});
it.each([false, true])('preserves the confirmed $10,000 Term Life minimum with and without verified coverage: verified=%s', async verified => {
    await render(verified ? coveragePageScenarios.verifiedExistingMember : coveragePageScenarios.interactive);
    const category = container.querySelector<HTMLInputElement>('input[name="coverage-categories"][value="LI"]')!;
    await act(async () => category.click());
    await click('See my coverage options'); await settle();
    const amount = container.querySelector<HTMLInputElement>('input[name="li-term:member-amount"]');
    expect(amount?.value, container.textContent ?? '').toBe('$10,000');
});
