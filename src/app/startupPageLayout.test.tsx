import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import LoadingSpinner from '../components/feedback/LoadingSpinner';
import insurer from '../../requirements/global/content/insurer.json';
import { startupMessages } from './homeStartupMessages';
import { isAdminCenterRoute, isTutorialPreviewRoute } from '../config/portalRoutes';

it.each([
  ['/admin-center/tutorials/advisor', false],
  ['/admin-center/tutorial-preview/page', true],
  ['/ADMIN-CENTER/tutorials/advisor', false],
  ['/ADMIN-CENTER/TUTORIAL-PREVIEW/page', true],
])('keeps the application startup loader out of %s', (path, isPreview) => {
  expect(isAdminCenterRoute(path)).toBe(true);
  expect(isTutorialPreviewRoute(path)).toBe(isPreview);
});

it.each(['/resume', '/resume-method', '/resume-code', '/advisor-login', '/coverage'])('shows a silent branded loader on cold entry to %s', path => {
  expect(isAdminCenterRoute(path)).toBe(false);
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

it('uses the authored insurer logo and gives the longer resolved Home message more reading time', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  const container = document.createElement('div');
  const root = createRoot(container);
  const homeMessages = startupMessages(new URL('https://example.test/portal/?site=asce'), '/portal/')!;
  expect(homeMessages[1]).toBe('Coverage underwritten by New York Life Insurance Company...');
  const messages = ['Please wait.', ...homeMessages];
  try {
    const logo = insurer['insurer.logo'];
    await act(async () => root.render(<LoadingSpinner fullPage variant="logo" messages={messages} />));
    const image = container.querySelector('img')!;
    expect(image.getAttribute('src')).toBe(logo.src);
    expect(image.getAttribute('alt')).toBe(logo.alt);
    expect(image.hasAttribute('width') || image.hasAttribute('height')).toBe(false);
    expect(container.querySelector('.MuiCircularProgress-root')).toBeNull();
    const visibleMessage = () => container.querySelector('[role="status"] p')?.textContent;
    for (const message of messages.slice(0, -1)) {
      const duration = Math.max(2200, [...message].length * 75);
      expect(visibleMessage()).toBe(message);
      await act(async () => { await vi.advanceTimersByTimeAsync(duration - 1); });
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
});
