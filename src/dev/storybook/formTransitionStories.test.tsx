import { readFileSync } from 'node:fs';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { InitialTransition } from '../../app/RoutePage.stories';
import { applicationRecovery } from '../../content/applicationRecovery';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';

const catalog = readSharedCatalogFile();
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('retries the same form after the simulated save fails', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const render = InitialTransition.render as unknown as (args: object, context: object) => ReactNode;
  const button = (text: string) => [...container.querySelectorAll('button')].find(item => item.textContent === text)!;
  const submit = () => container.querySelector<HTMLButtonElement>('button[form="membership-form"]')!;
  try {
    await act(async () => root.render(<MemoryRouter initialEntries={['/membership']}>
      {render({}, { loaded: { catalog } })}
    </MemoryRouter>));
    const firstName = () => container.querySelector<HTMLInputElement>('input[name="first-name"]');
    expect(firstName()?.value).toBe('Jordan');
    await act(async () => submit().click());
    expect(submit().disabled).toBe(true);
    await act(async () => button('Fail simulated save').click());
    expect(container.textContent).toContain(applicationRecovery['technical-error'].message);
    expect(firstName()?.value).toBe('Jordan');
    await act(async () => submit().click());
    await act(async () => button('Complete simulated save').click());
    await vi.waitFor(() => expect(container.textContent).toContain('The application would now open /eligibility'));
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});
