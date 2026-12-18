import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  document.querySelector('meta[name="portal-local-storybook"]')?.remove();
  document.querySelector('meta[name="portal-offline-storybook"]')?.remove();
  vi.unstubAllEnvs();
  vi.resetModules();
});

it('opens the embedded manager, deep links, and previews from the same HTML file', async () => {
  vi.stubEnv('VITE_STANDALONE_HTML', 'true');
  const marker = document.createElement('meta');
  marker.name = 'portal-offline-storybook';
  document.head.append(marker);
  const { getStorybookUrl, getStorybookStoryUrl, getStorybookPreviewUrl } = await import('./storybook');
  const file = location.origin + location.pathname;
  expect(getStorybookUrl()).toBe(`${file}?path=/`);
  expect(getStorybookStoryUrl('example--default')).toBe(`${file}?path=/story/example--default`);
  expect(getStorybookPreviewUrl('example--default')).toBe(`${file}?id=example--default&viewMode=story`);
});

it('opens the local package Storybook and its previews from the same origin', async () => {
  vi.stubEnv('VITE_STANDALONE_HTML', 'true');
  vi.stubEnv('VITE_STORYBOOK_URL', 'https://storybook.example');
  const marker = document.createElement('meta');
  marker.name = 'portal-local-storybook';
  document.head.append(marker);
  const { getStorybookUrl, getStorybookStoryUrl, getStorybookPreviewUrl } = await import('./storybook');
  expect(getStorybookUrl()).toBe(location.origin);
  expect(getStorybookStoryUrl('example--default')).toBe(`${location.origin}/?path=/story/example--default`);
  expect(getStorybookPreviewUrl('example--default')).toBe(`${location.origin}/iframe.html?id=example--default&viewMode=story`);
});

it('uses the configured Storybook URL for the standalone HTML outside the package', async () => {
  vi.stubEnv('VITE_STANDALONE_HTML', 'true');
  vi.stubEnv('VITE_STORYBOOK_URL', 'https://storybook.example/');
  const { getStorybookUrl } = await import('./storybook');
  expect(getStorybookUrl()).toBe('https://storybook.example');
});
