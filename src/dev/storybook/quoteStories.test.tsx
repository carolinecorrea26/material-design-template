import { readFileSync } from 'node:fs';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { EligibilityAlreadyKnown } from '../../components/coverage/QuoteCalculator.stories';
import { getPrototypeLibrary } from '../../domain/prototypeLibrary';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';

const catalog = readSharedCatalogFile();
afterEach(() => vi.unstubAllGlobals());

it('runs the shared election check and continues from Quote to Membership', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', () => 0);
  const previous = getPrototypeLibrary();
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const render = EligibilityAlreadyKnown.render as unknown as (args: object, context: object) => ReactNode;
  const clickButton = (name: string) => act(async () => {
    [...document.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.trim() === name)!.click();
  });
  const select = (selector: string) => act(async () => document.querySelector<HTMLInputElement>(selector)!.click());
  try {
    await act(async () => root.render(<MemoryRouter>{render({}, { id: 'quote-handoff', loaded: { catalog } })}</MemoryRouter>));
    expect(document.querySelector('input[name="qc-birth-date"]')).toBeNull();
    await select('input[name="coverage-categories"][value="LI"]');
    await select('input[name="gender"][value="female"]');
    await select('input[name="smoker"][value="no"]');
    await clickButton('See my quote');
    await clickButton('Apply for coverage');
    expect(document.body.textContent).toContain('Please select at least one coverage to continue.');
    await select('input[name="li-term-selection"]');
    await clickButton('Apply for coverage');
    expect(container.textContent).toContain('The application would now open /membership');
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
  expect(getPrototypeLibrary()).toBe(previous);
});
