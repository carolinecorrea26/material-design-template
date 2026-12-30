import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import AppFooter from './AppFooter';
import { getActiveClient } from '../../config/client/getActiveClient';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../../domain/prototypeLibrary';
import { validateSharedCatalog } from '../../persistence/sharedCatalog';
import { readSharedCatalogFile } from '../../test/sharedCatalogFile';
let root: Root | undefined, container: HTMLDivElement;
afterEach(async () => { if (root) await act(async () => root!.unmount()); root = undefined; container?.remove(); installPrototypeLibrary(null); vi.unstubAllGlobals(); });
it('keeps the Site identity in the footer and opens all three printable documents', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  window.history.replaceState(null, '', '/?site=asce');
  const catalog = validateSharedCatalog(readSharedCatalogFile());
  const library = resolvePrototypeLibrary(catalog.data, 'asce', 'footer-print');
  installPrototypeLibrary(library);
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  await act(async () => root!.render(<AppFooter client={getActiveClient()} />));
  const { footer, shared } = library.content;
  const frame = container.querySelector('footer')!;
  expect(frame.querySelector('img')?.getAttribute('src')).toBe(shared.insurerLogo.src);
  for (const text of [footer.underwrittenBy.name, footer.underwrittenBy.policyForm, library.client.branding.name, ...library.client.licenseInfo ?? []]) {
    expect(frame.textContent).toContain(text);
  }
  for (const label of Object.values(footer.links)) {
    await act(async () => [...container.querySelectorAll('a')].find(link => link.textContent === label)!.click());
    if (label === footer.links.disclosures) {
      const dialog = document.querySelector('[role="dialog"]')!;
      for (const text of [...footer.legal, footer.ratingsAsOf, ...footer.ratings.flatMap(({ grade, source }) => [grade, source])]) {
        expect(dialog.textContent).toContain(text);
      }
    }
    const actions = document.querySelector('.MuiDialogActions-root')!;
    expect(actions.textContent).toContain('Print');
    expect(actions.textContent).toContain('Close');
    await act(async () => [...actions.querySelectorAll('button')].find(button => button.textContent === 'Close')!.click());
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 250)); });
  }
});
