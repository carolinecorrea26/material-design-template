const DEFAULT_STORYBOOK_URL = "http://localhost:6006";
const offlineStorybook = Boolean(import.meta.env.VITE_STANDALONE_HTML)
  && typeof document !== 'undefined'
  && document.querySelector('meta[name="portal-offline-storybook"]');
const bundledStorybook = Boolean(import.meta.env.VITE_STANDALONE_HTML)
  && typeof window !== 'undefined'
  && window.location.protocol === 'http:'
  && document.querySelector('meta[name="portal-local-storybook"]');

export const storybookBaseUrl = (
  bundledStorybook ? window.location.origin : import.meta.env.VITE_STORYBOOK_URL?.trim() || DEFAULT_STORYBOOK_URL
).replace(/\/+$/, "");

export function getStorybookUrl(route = ""): string {
  if (offlineStorybook) {
    const file = new URL(window.location.href);
    file.hash = '';
    file.search = route.slice(route.indexOf('?') + 1) || 'path=/';
    return file.href;
  }
  if (!route) return storybookBaseUrl;
  return `${storybookBaseUrl}/${route.replace(/^\/+/, "")}`;
}

export function getStorybookDocsUrl(storybookId: string): string {
  return getStorybookUrl(`?path=/docs/${storybookId}--docs`);
}

export function getStorybookStoryUrl(storybookStoryId: string): string {
  return getStorybookUrl(`?path=/story/${storybookStoryId}`);
}

/** Embed the same registered example without the Storybook manager chrome. */
export function getStorybookPreviewUrl(storyId: string): string {
  return getStorybookUrl(`iframe.html?id=${encodeURIComponent(storyId)}&viewMode=story`);
}
