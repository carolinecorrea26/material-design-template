import { standaloneStorybookUrl } from './standaloneStorybook';

const DEFAULT_STORYBOOK_URL = "http://localhost:6006";

export const storybookBaseUrl = (
  import.meta.env.VITE_STORYBOOK_URL?.trim() || DEFAULT_STORYBOOK_URL
).replace(/\/+$/, "");

export function getStorybookUrl(route = ""): string {
  if (import.meta.env.VITE_STANDALONE_HTML) return standaloneStorybookUrl(window.location.href, route);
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
