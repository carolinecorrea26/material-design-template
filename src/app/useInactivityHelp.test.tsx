import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import useInactivityHelp from './useInactivityHelp';

function HelpProbe({ delayMinutes, site = 'test-site' }: { delayMinutes: number; site?: string }) {
  const { openOnInactivity, dismissInactivityHelp } = useInactivityHelp(site, delayMinutes);
  return <><output>{openOnInactivity ? 'Help opened' : ''}</output><button onClick={dismissInactivityHelp}>Close</button></>;
}

it('waits for a visible, uninterrupted idle period and prompts once per Site per tab', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const tick = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
  const changeVisibility = (value: boolean) => {
    hidden.mockReturnValue(value);
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const idlePeriod = 60_000;
  const result = () => host.querySelector('output')?.textContent;

  try {
    await act(async () => root.render(<HelpProbe delayMinutes={0} />));
    await tick(idlePeriod);
    expect(result()).toBe('');

    await act(async () => root.render(<HelpProbe delayMinutes={1} />));
    await tick(idlePeriod - 1);
    window.dispatchEvent(new Event('keydown'));
    await tick(1);
    expect(result()).toBe('');

    changeVisibility(true);
    await tick(idlePeriod);
    expect(result()).toBe('');
    changeVisibility(false);
    await tick(idlePeriod);
    expect(result()).toBe('Help opened');

    await act(async () => root.render(<HelpProbe key="next-page" delayMinutes={1} />));
    await tick(idlePeriod);
    expect(result()).toBe('');

    await act(async () => root.render(<HelpProbe key="first-visit" site="other-site" delayMinutes={1} />));
    await act(async () => host.querySelector('button')!.click());
    await act(async () => root.render(<HelpProbe key="reloaded" site="other-site" delayMinutes={1} />));
    await tick(idlePeriod);
    expect(result()).toBe('');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    sessionStorage.removeItem('inactivity-help:shown:test-site');
    sessionStorage.removeItem('inactivity-help:shown:other-site');
    hidden.mockRestore();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
