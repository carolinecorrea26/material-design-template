import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import AppDrawer, { useDrawerNavigation } from './AppDrawer';
import navigationCopy from '../../../requirements/global/content/wording/navigation.json';

it("opens the side-panel variation from the right at full height on mobile", async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<AppDrawer open title="Menu" onClose={() => {}} mobilePresentation="side-panel">Navigation</AppDrawer>));
    const paper = document.querySelector<HTMLElement>('.MuiDrawer-paperAnchorRight');
    expect(paper?.textContent).toContain('Navigation');
    expect(getComputedStyle(paper!.firstElementChild!).height).toBe('100dvh');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

function OpenView({ label, nextTitle, children }: { label: string; nextTitle: string; children: React.ReactNode }) {
  const openDrawer = useDrawerNavigation()!;
  return <button onClick={() => openDrawer({ title: nextTitle, content: children })}>{label}</button>;
}

it.each([false, true])('keeps one drawer and restores its previous views and focus (desktop %s)', async desktop => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', (query: string) => ({
    media: query, matches: desktop, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const onClose = vi.fn();
  const getTitle = () => document.querySelector('.MuiDrawer-paper h2')?.textContent;
  const click = async (button: HTMLButtonElement) => act(async () => { button.focus(); button.click(); });
  const backSelector = `[aria-label="${navigationCopy['navigation.back']}"]`;
  try {
    await act(async () => root.render(
      <AppDrawer open onClose={onClose} title="Menu">
        <OpenView label="Open review" nextTitle="Review">
          <OpenView label="Open details" nextTitle="Details">Coverage notes</OpenView>
        </OpenView>
      </AppDrawer>,
    ));
    const paper = document.querySelector('.MuiDrawer-paper')!;
    expect(paper.classList.contains(`MuiDrawer-paperAnchor${desktop ? 'Right' : 'Bottom'}`)).toBe(true);
    const opener = Array.from(paper.querySelectorAll('button')).find(button => button.textContent === 'Open review')!;
    await click(opener);
    expect(getTitle()).toBe('Review');
    await click(Array.from(paper.querySelectorAll('button')).find(button => button.textContent === 'Open details')!);
    expect(getTitle()).toBe('Details');
    expect(document.querySelectorAll('.MuiDrawer-paper')).toHaveLength(1);
    expect(document.querySelector('.MuiDrawer-paper')).toBe(paper);
    await click(paper.querySelector<HTMLButtonElement>(backSelector)!);
    expect(getTitle()).toBe('Review');
    expect(document.activeElement?.textContent).toBe('Open details');
    await click(paper.querySelector<HTMLButtonElement>(backSelector)!);
    expect(getTitle()).toBe('Menu');
    expect(document.activeElement).toBe(opener);
    expect(onClose).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
