import { canonicalSiteKey } from '../domain/siteIdentity.mjs';
import { formFlow } from "./formFlow";
import type { PageId } from "../types";
import { getPageDefinitions } from "./pages";
import type { SiteId } from "../data";
import type { FormTemplate } from './template/resolveTemplate';

type PreviewOptions = { template?: FormTemplate | null; autofill?: boolean };

export function getSitePrototypeUrl(siteId: SiteId, storedHomePath?: string, options?: PreviewOptions): string {
  return getSitePagePrototypeUrl(siteId, "home", storedHomePath, options);
}

/** Build an app-relative preview URL for the deployed app or the standalone document. */
export function portalPreviewUrl(path: string): URL {
  const route = path.replace(/^\/+/, '');
  if (import.meta.env.VITE_STANDALONE_HTML) {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = `/${route}`;
    return url;
  }
  return new URL(route, new URL(import.meta.env.BASE_URL, window.location.origin));
}

/** Exit the current Site's preview before choosing another Site or the default. */
export function preparePrototypeSiteSwitch(siteId?: SiteId): string {
  const url = new URL(window.location.href);
  for (const key of ['site', 'client', 'template', 'environment', 'buildSite', 'browserDraft', 'portalDraft', 'templateDraft', 'draftVersion', 'editorPreview', 'autofill']) {
    url.searchParams.delete(key);
  }
  for (const key of ['activeSiteId', 'activeClientId', 'activeFormTemplate', 'previewBuildSite', 'siteBuilderBrowserPreview', 'prototypeReleaseEnvironment']) {
    window.sessionStorage.removeItem(key);
  }
  if (siteId) {
    const key = canonicalSiteKey(siteId);
    url.searchParams.set('site', key);
    window.sessionStorage.setItem('activeSiteId', key);
  }
  return url.href;
}

/** Full navigation boots the selected Site before the existing autofill initializer runs. */
export function getSitePagePrototypeUrl(siteId: SiteId, pageId: PageId, storedPath?: string, options: PreviewOptions = {}): string {
  const path = storedPath ?? getPageDefinitions().find(page => page.id === pageId)?.path;
  if (path === undefined) throw new Error(`Missing page path for ${siteId}: ${pageId}`);
  const standalone = import.meta.env.VITE_STANDALONE_HTML;
  const url = portalPreviewUrl(path);
  url.searchParams.set("site", canonicalSiteKey(siteId));
  const individualPage = formFlow.includes(pageId);
  if (options.autofill ?? individualPage) {
    if (standalone) {
      const route = new URL(url.hash.slice(1), 'https://prototype.invalid');
      route.searchParams.set("autofill", pageId);
      url.hash = route.pathname + route.search + route.hash;
    } else {
      url.searchParams.set("autofill", pageId);
    }
  }
  // Library page inspection defaults to the full frame. A draft can defer to its own layout.
  const template = options.template === undefined && individualPage ? 'multi' : options.template;
  if (template) url.searchParams.set('template', template);
  return url.toString();
}

