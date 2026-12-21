import { readFileSync } from 'node:fs';
import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { useForm } from 'react-hook-form';
import { afterEach, expect, it, vi } from 'vitest';
import DynamicList from './DynamicList';
import CoverageNeedsCalculator from '../../app/sections/ConfiguredCoverageNeedsCalculator';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../../domain/prototypeLibrary';
import { freshStartSource } from '../../domain/freshStartCatalog';
import { getFieldSurface } from '../../config/fields/storedSurfaces';
import { validateSharedCatalog } from '../../persistence/sharedCatalog';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';

const baseline = validateSharedCatalog(readSharedCatalogFile()).data;
afterEach(() => { installPrototypeLibrary(null); vi.unstubAllGlobals(); });
it('renders and edits health rows from saved bindings and enforces authored limits', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const data = structuredClone(baseline);
  const source = structuredClone(freshStartSource());
  const details = (source.fields.fieldDetails as { fields: { id: string; label: unknown }[] }).fields;
  source.pages['health-si'].surfaces!.healthSiDetails.definition!.maxItems = 1;
  source.pages['health-si'].surfaces!.healthSiDetails.definition!.fields = source.pages['health-si'].surfaces!.healthSiDetails.definition!.fields.slice(1, 2);
  source.pages['health-si'].surfaces!.healthSiDetails.definition!.fields[0].valueKey = 'history';
  details.find(row => row.id === 'health-detail-conditions')!.label = 'Saved medical history';
  installPrototypeLibrary(resolvePrototypeLibrary(data, 'asce', 'test', source));
  let readValues: (() => unknown) | undefined;
  function Form() {
    const { control, getValues } = useForm({ defaultValues: { details: [{ history: 'Existing saved details', retainedHiddenDetail: 'Preserved' }] } });
    useEffect(() => { readValues = getValues; }, [getValues]);
    const surface = getFieldSurface('healthSiDetails');
    return <DynamicList control={control as never} name="details" label={surface.label} maxItems={surface.maxItems} mapping={surface.mapping} renderItem={item => item.history} />;
  }
  const container = document.createElement('div'); document.body.append(container); const root = createRoot(container);
  try {
    await act(async () => root.render(<Form />));
    expect(container.textContent).toContain('Existing saved details');
    expect(container.textContent).not.toContain('Add details');
    await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Edit')!.click());
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Saved medical history');
    expect(dialog.querySelector('textarea')?.value).toBe('Existing saved details');
    expect(dialog.querySelectorAll('textarea').length).toBe(2); // visible MUI input and sizing mirror
    await act(async () => [...dialog.querySelectorAll('button')].find(button => button.textContent === 'Save')!.click());
    expect(readValues!()).toEqual({ details: [{ history: 'Existing saved details', retainedHiddenDetail: 'Preserved' }] });
  } finally { await act(async () => root.unmount()); container.remove(); }
});

it('renders calculator input membership and order from stored data', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const data = structuredClone(baseline);
  const source = structuredClone(freshStartSource());
  const details = (source.fields.fieldDetails as { fields: { id: string; label: unknown }[] }).fields;
  const income = source.pages.home.surfaces!.needsCalculator.definition!;
  income.fields = [income.fields[1], income.fields[0]];
  details.find(row => row.id === 'needs-other-annual-income')!.label = 'Saved other income';
  installPrototypeLibrary(resolvePrototypeLibrary(data, 'asce', 'test', source));
  const container = document.createElement('div'); document.body.append(container); const root = createRoot(container);
  try {
    await act(async () => root.render(<CoverageNeedsCalculator />));
    const section = container.querySelector('[role="tabpanel"]:not([hidden]) section')!;
    expect([...section.querySelectorAll('label')].map(label => label.textContent)).toEqual([
      'Saved other income',
      'Total annual income your family would need if something were to suddenly happen to you',
    ]);
    expect(section.querySelectorAll('input')).toHaveLength(2);
  } finally { await act(async () => root.unmount()); container.remove(); }
});

it('uses authored verification method and question labels through the real dialog flow', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const data = structuredClone(baseline);
  const source = structuredClone(freshStartSource());
  (source.fields.fieldDetails as { fields: { id: string; label: string }[] }).fields.find(row => row.id === 'verification-method')!.label = 'Saved verification methods';
  source.verification.questions[0].question = 'Saved security question';
  installPrototypeLibrary(resolvePrototypeLibrary(data, 'asce', 'test', source));
  const { default: MemberVerification } = await import('../verification/MemberVerification');
  const container = document.createElement('div'); document.body.append(container); const root = createRoot(container);
  try {
    await act(async () => root.render(<MemberVerification open onClose={() => undefined} />));
    let dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Saved verification methods');
    await act(async () => (dialog.querySelector('input[value="security-questions"]') as HTMLInputElement).click());
    await act(async () => [...dialog.querySelectorAll('button')].find(button => button.textContent === 'Next')!.click());
    dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Saved security question');
    expect(dialog.querySelectorAll('input[type="radio"]')).toHaveLength(15);
  } finally { await act(async () => root.unmount()); container.remove(); }
});
