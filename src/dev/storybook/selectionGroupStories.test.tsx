import { readFileSync } from 'node:fs';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { CheckboxRowUnselected, RadioRow } from '../../components/forms/SelectionGroup.stories';
import { getSurfaceField } from '../../config/fields/storedSurfaces';
import { getPrototypeLibrary, installPrototypeLibrary } from '../../domain/prototypeLibrary';
import { buildGlobalTemplate } from './globalTemplate';

const catalog = JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));
afterEach(() => vi.unstubAllGlobals());

it.each([
  ['Payment', CheckboxRowUnselected, 'paymentBank', 'bank-authorization', 'input[type="checkbox"]'],
  ['Quote', RadioRow, 'quoteInputs', 'smoker', 'input[type="radio"][value="no"]'],
] as const)('renders and updates the compiled %s control in Storybook', async (_name, story, surface, fieldId, selector) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const previous = getPrototypeLibrary();
  const library = buildGlobalTemplate(catalog);
  installPrototypeLibrary(library);
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const render = story.render as unknown as (args: object, context: object) => ReactNode;
  try {
    await act(async () => root.render(render({}, {})));
    expect(container.textContent).toContain(getSurfaceField(surface, fieldId, library)!.label);
    const input = container.querySelector<HTMLInputElement>(selector)!;
    expect(input.checked).toBe(false);
    await act(async () => input.click());
    expect(input.checked).toBe(true);
  } finally {
    await act(async () => root.unmount());
    container.remove();
    installPrototypeLibrary(previous);
  }
});
