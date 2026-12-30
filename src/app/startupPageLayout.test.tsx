import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import LoadingSpinner from '../components/feedback/LoadingSpinner';
import insurer from '../../requirements/global/content/wording/insurer.json';
import { homeStartupMessages, startupMessages } from './homeStartupMessages';

it.each(['/resume', '/resume-method', '/resume-code', '/advisor-login', '/coverage', '/admin-center'])('shows a silent branded loader on cold entry to %s', path => {
  const messages = startupMessages(new URL(`https://example.test/portal${path}?site=asce`), '/portal/');
  expect(messages).toBeUndefined();
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(<LoadingSpinner fullPage variant="logo" messages={messages} />);
  const status = container.querySelector('[role="status"]')!;
  status.querySelectorAll('style').forEach(style => style.remove());
  expect(status.getAttribute('aria-label')).toBe('Loading page');
  expect(status.textContent).toBe('');
  expect(status.querySelector('img')?.getAttribute('src')).toBe(insurer['insurer.logo'].src);
});

it.each(['multi', 'single', 'express'])('starts with the same Home message for %s', template => {
  const messages = ['Coverage underwritten by New York Life...'];
  expect(startupMessages(new URL(`https://example.test/portal/?site=asce&template=${template}`), '/portal/')).toEqual(messages);
  expect(startupMessages(new URL(`file:///admin-center.html?site=asce&template=${template}#/`), './', true)).toEqual(messages);
});

it('shows the resolved Home messages in order with time to read each one', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  const container = document.createElement('div');
  const root = createRoot(container);
  const messages = homeStartupMessages('ASCE');
  expect(messages).toEqual([
    'Coverage underwritten by New York Life...',
    'Application for ASCE-sponsored insurance...',
    'Getting your application ready...',
  ]);
  expect(homeStartupMessages('AMA')[1]).toBe('Application for AMA-sponsored insurance...');
  try {
    const logo = insurer['insurer.logo'];
    await act(async () => root.render(<LoadingSpinner fullPage variant="logo" messages={homeStartupMessages()} />));
    const image = container.querySelector('img')!;
    expect(image.getAttribute('src')).toBe(logo.src);
    expect(image.getAttribute('alt')).toBe(logo.alt);
    expect(image.hasAttribute('width') || image.hasAttribute('height')).toBe(false);
    expect(container.querySelector('.MuiCircularProgress-root')).toBeNull();
    const visibleMessage = () => container.querySelector('[role="status"] p')?.textContent;
    expect(visibleMessage()).toBe(messages[0]);
    expect(vi.getTimerCount()).toBe(0);
    const elapsedBeforeSiteResolved = 2_000;
    await act(async () => { await vi.advanceTimersByTimeAsync(elapsedBeforeSiteResolved); });
    await act(async () => root.render(<LoadingSpinner fullPage variant="logo" messages={messages} />));
    for (const [index, message] of messages.slice(0, -1).entries()) {
      const duration = Math.max(2200, [...message].length * 75);
      const elapsed = index === 0 ? elapsedBeforeSiteResolved : 0;
      expect(visibleMessage()).toBe(message);
      await act(async () => { await vi.advanceTimersByTimeAsync(duration - elapsed - 1); });
      expect(visibleMessage()).toBe(message);
      await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    }
    expect(visibleMessage()).toBe(messages.at(-1));
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('uses Home copy only inside the configured base', () => {
  expect(startupMessages(new URL('https://example.test/portals/'), '/portal/')).toBeUndefined();
  expect(startupMessages(new URL('file:///admin-center.html#/admin-center'), './', true)).toBeUndefined();
});
