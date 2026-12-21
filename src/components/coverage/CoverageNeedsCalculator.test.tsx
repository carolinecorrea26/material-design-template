import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../../domain/prototypeLibrary';
import { formatUSD } from '../../utils/formatUSD';
import { requirementText } from '../../domain/requirementContent';
import { calculateCoverageNeed } from '../../domain/coverageNeeds';
import CoverageNeedsCalculator from '../../app/sections/ConfiguredCoverageNeedsCalculator';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';

afterEach(() => { installPrototypeLibrary(null); vi.unstubAllGlobals(); });

it('calculates both estimates with effective Site fields and keeps separate tab results', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const catalog = readSharedCatalogFile();
  const library = resolvePrototypeLibrary(catalog.data, 'asce', 'needs-copy');
  library.content.coverage.needsCalculator.intro = 'Configured calculator introduction.';
  library.fieldSurfaces.needsCalculator.mapping.fields[0].label = 'Configured income field';
  installPrototypeLibrary(library);

  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const panel = () => host.querySelector('[role="tabpanel"]:not([hidden])')!;
  const sliders = () => [...panel().querySelectorAll<HTMLInputElement>('input[type="range"]')];
  const yearChoices = () => sliders()
    .map(control => document.getElementById(control.getAttribute('aria-labelledby')!.split(' ')[0])?.textContent);
  const headings = () => [...panel().querySelectorAll('section [role="presentation"]')].map(node => node.textContent);
  const tab = (name: string) => [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
    .find(button => button.textContent === name)!;
  const calculate = () => [...host.querySelectorAll<HTMLButtonElement>('button')]
    .find(button => button.textContent === 'Calculate')!;
  const submit = async () => act(async () => calculate().click());
  const output = () => host.querySelector('output')?.textContent;
  const input = (name: string) => panel().querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  const enter = async (name: string, value: string) => {
    const field = input(name);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  try {
    await act(async () => root.render(<CoverageNeedsCalculator />));
    expect(host.textContent).toContain('Configured calculator introduction.');
    expect(calculate().disabled).toBe(false);
    expect(tab('Life Calculator').getAttribute('aria-selected')).toBe('true');
    expect(host.querySelector('output')?.getAttribute('aria-label')).toBe('Your estimated life insurance need:');
    expect(host.querySelector('output')?.textContent).toBe('');
    expect(headings()).toEqual(['Income', 'Expenses', 'Assets']);
    expect(panel().querySelectorAll('[data-analytics-field]')).toHaveLength(10);
    expect(yearChoices()).toEqual(['Years of Income Needed', 'Years before college']);
    expect(sliders().map(({ min, max, value }) => [min, max, value])).toEqual([
      ['10', '35', '10'],
      ['5', '15', '5'],
    ]);
    expect(input('needs-annual-income').labels?.[0].textContent).toBe('Configured income field');
    expect(input('needs-annual-income').value).toBe('');
    await enter('needs-annual-income', '120,000');
    expect(input('needs-annual-income').value).toBe('$120,000');
    await enter('needs-college-capital', '100000');
    await submit();
    expect(output()).toBe('$1,151,000');

    const advanceIncomeYears = async () => act(async () => {
      sliders()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    await advanceIncomeYears();
    expect(sliders()[0].value).toBe('15');
    await advanceIncomeYears();
    await submit();
    expect(output()).toBe('$1,943,000');

    await act(async () => tab('Disability Calculator').click());
    expect(tab('Disability Calculator').getAttribute('aria-selected')).toBe('true');
    expect(headings()).toEqual(['Monthly Income Available', 'Monthly Expenses']);
    expect(panel().querySelectorAll('input[inputmode="numeric"]')).toHaveLength(17);
    expect(yearChoices()).toEqual([]);
    expect(input('needs-mortgage-or-rent').labels?.[0].textContent).toBe('Mortgage (including property tax) or rent');
    expect(input('needs-mortgage-or-rent').value).toBe('');
    await enter('needs-mortgage-or-rent', '1250');
    await enter('needs-monthly-investment-income', '1');
    await submit();
    expect(output()).toBe('$1,200 per month');

    await enter('needs-monthly-investment-income', '1251');
    await submit();
    expect(output()).toBe('Your inputs show no additional coverage need.');
    await enter('needs-monthly-investment-income', '1250');
    await submit();
    expect(output()).toBe('$0 per month');

    await act(async () => tab('Life Calculator').click());
    expect(input('needs-annual-income').value).toBe('$120,000');
    expect(sliders()[0].value).toBe('20');
    expect(output()).toBe('$1,943,000');
    await act(async () => tab('Disability Calculator').click());
    expect(input('needs-mortgage-or-rent').value).toBe('$1,250');
    expect(host.querySelector('output')?.getAttribute('aria-label')).toBe('Your estimated disability insurance need:');
    expect(output()).toBe('$0 per month');
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it('matches the supplied Life example and preserves the final-expense threshold', () => {
  expect(calculateCoverageNeed('life', {
    'needs-annual-income': '$120,000',
    'needs-other-annual-income': '$1,000',
    'needs-years-to-replace': '20',
    'needs-final-expenses': '$10,000',
    'needs-outstanding-debts': '$320,000',
    'needs-college-capital': '$100,000',
    'needs-years-before-college': '10',
    'needs-savings-investments': '$50,000',
    'needs-retirement-savings': '$100,000',
    'needs-existing-coverage': '$20,000',
  })).toBe(2_083_600);
  expect(calculateCoverageNeed('life', { 'needs-final-expenses': '374999' })).toBe(374_999);
  expect(calculateCoverageNeed('life', { 'needs-final-expenses': '375000' })).toBe(15_000);
});

it('uses the existing canonical unavailable-rate wording for non-finite currency values', () => {
  expect(formatUSD(NaN)).toBe(requirementText('coverage.estimated-rate.estimate-unavailable'));
  expect(formatUSD(Infinity)).toBe(requirementText('coverage.estimated-rate.estimate-unavailable'));
});
