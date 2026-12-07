import { canonicalSiteKey } from '../domain/siteIdentity.mjs';
import { formFlow } from "./formFlow";
import type { PageId } from "../types";
import { getPagePath } from "./pages";
import type { SiteId } from "../data";

export function getSitePrototypeUrl(siteId: SiteId, storedHomePath?: string): string {
  return getSitePagePrototypeUrl(siteId, "home", storedHomePath);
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
export function getSitePagePrototypeUrl(siteId: SiteId, pageId: PageId, storedPath?: string): string {
  const standalone = import.meta.env.VITE_STANDALONE_HTML;
  const appBaseUrl = standalone ? new URL(window.location.href) : new URL(import.meta.env.BASE_URL, window.location.origin);
  const pagePath = (storedPath ?? getPagePath(pageId)).replace(/^\/+/, "");
  const url = standalone ? new URL(appBaseUrl.href.split('#')[0]) : new URL(pagePath, appBaseUrl);
  if (standalone) { url.search = ''; url.hash = '/' + pagePath; }
  url.searchParams.set("site", canonicalSiteKey(siteId));
  if (formFlow.includes(pageId)) {
    url.searchParams.set("autofill", pageId);
    // Page inspection needs the full application chrome, independent of a
    // previously selected single-page template in this browser session.
    url.searchParams.set("template", "multi");
  }
  return url.toString();
}

