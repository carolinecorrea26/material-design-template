import { readFileSync } from 'node:fs';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { ApplicationSessionContext } from '../../app/ApplicationSessionContext';
import { getPrototypeLibrary } from '../../domain/prototypeLibrary';
import { Empty, WithoutPhysicianInformation, FinancialThreshold, BelowFinancialThreshold, DisabilityRecords, SpouseOnlyDisability, RestoredFollowups } from '../../components/profile/ProfilePage.stories';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';
const catalog = readSharedCatalogFile();
afterEach(() => vi.unstubAllGlobals());
it.each([
  ['Default effective policy', Empty, false],
  ['Physician section hidden', WithoutPhysicianInformation, false],
  ['Synthetic threshold reached', FinancialThreshold, true],
  ['Synthetic threshold not reached', BelowFinancialThreshold, false],
  ['Spouse-only DI', SpouseOnlyDisability, false],
  ['Configured disability record', DisabilityRecords, false],
  ['Quick Decision follow-ups', RestoredFollowups, false],
] as const)('renders Profile %s from the real page and cleans up its fixture', async (name, story, financial) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const previous = getPrototypeLibrary();
  const container = document.createElement('div'), root = createRoot(container); document.body.append(container);
  const render = story.render as unknown as (args: object, context: object) => ReactNode;
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/profile']}><ApplicationSessionContext.Provider value={{ reviewSubmitted: false, advisorApplicantFlow: false, markReviewSubmitted: () => {}, setAdvisorApplicantFlow: () => {}, resetApplicationSession: () => {} }}>{render({}, { id: name, loaded: { catalog } })}</ApplicationSessionContext.Provider></MemoryRouter>));
    expect(container.querySelector('input[name="total-net-worth"]') !== null).toBe(financial);
    expect(container.textContent).toContain('Other coverage');
    expect(container.textContent?.includes('Physician information')).toBe(story !== WithoutPhysicianInformation);
    if (story === SpouseOnlyDisability) {
      expect(container.querySelector('input[name="height-feet"]')).toBeNull();
      expect(container.querySelector('input[name="spouse-height-feet"]')).not.toBeNull();
    }
    if (story === RestoredFollowups) expect(container.querySelector('input[name="drivers-license-number"]')).not.toBeNull();
    if (story === DisabilityRecords) {
      expect(container.textContent).toContain('Example Carrier');
      const button = (within: ParentNode, name: string) => [...within.querySelectorAll<HTMLButtonElement>('button')].find(control => control.textContent?.trim() === name)!;
      await act(async () => button(container, 'Add Company').click());
      const dialog = document.querySelector('[role="dialog"]')!;
      await act(async () => button(dialog, 'Save').click());
      // Native required controls stop the submit before React Hook Form. Also
      // inspect the shared field error when a submit event reaches the form.
      expect(dialog.querySelector('form')?.checkValidity()).toBe(false);
      await act(async () => dialog.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
      expect(dialog.textContent).toMatch(/company.*required/i);
    }
  } finally { await act(async () => root.unmount()); container.remove(); }
  expect(getPrototypeLibrary()).toBe(previous);
});
