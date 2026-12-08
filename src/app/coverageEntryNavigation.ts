import { matchPath } from 'react-router-dom';
import { invalidCoverageEntryPage } from '../config/client/coverageCategoryScope';
import { getConfiguredPages, getPagePath } from '../config/pages';
import { getResolvedFormFlow } from '../config/formFlow';
import { getPrototypeLibrary } from '../domain/prototypeLibrary';
import { requirementUrlValues } from '../domain/requirementUrlParameters';
import type { Page } from '../domain/pages';

export const acceptsCoverageEntry = (page: Page) => page.type !== 'error' && page.flow !== 'internal';

export function coverageEntryRedirect(params: URLSearchParams) {
  const errorPage = invalidCoverageEntryPage(params);
  if (!errorPage) return null;
  const context = new URLSearchParams();
  for (const key of ['site', 'client']) {
    const value = params.get(key);
    if (value) context.set(key, value);
  }
  return getPagePath(errorPage) + (context.size ? `?${context}` : '');
}

function standaloneEntrySearch(documentUrl: URL, route: URL) {
  const search = new URLSearchParams(documentUrl.search);
  for (const [key, value] of route.searchParams) {
    if (key !== 'site' && key !== 'client' && !search.has(key)) search.set(key, value);
  }
  return search;
}

/** Reject invalid initial links before form startup reads or saves campaign state. */
export function normalizeInitialCoverageEntry(url: URL, base: string, standalone: boolean) {
  const route = standalone ? new URL(url.hash.startsWith('#/') ? url.hash.slice(1) : '/', 'https://prototype.invalid') : url;
  const baseUrl = new URL(base, url);
  const basePath = standalone ? '/' : baseUrl.pathname;
  if (!route.pathname.toLowerCase().startsWith(basePath.toLowerCase())) return null;
  const destination = coverageEntryRedirect(standalone ? standaloneEntrySearch(url, route) : route.searchParams);
  if (!destination) return null;
  const pathname = '/' + route.pathname.slice(basePath.length);
  if (!getConfiguredPages().some(page => acceptsCoverageEntry(page) && matchPath(page.path, pathname))) return null;
  if (!standalone) return new URL(destination.slice(1), baseUrl);
  const result = new URL(url);
  result.hash = destination;
  result.search = new URL(destination, url).search;
  return result;
}

/** Entry links select routes before the router and application providers mount. */
export function normalizeInitialApplicationEntry(url: URL, base: string, standalone: boolean) {
  if (!url.searchParams.has('form') && !url.searchParams.has('apply') && !standalone) return null;
  const homePath = getPagePath('home');
  const route = standalone ? new URL(url.hash.startsWith('#/') ? url.hash.slice(1) : homePath, 'https://prototype.invalid') : url;
  const baseUrl = new URL(base, url);
  const entryPath = standalone ? route.pathname : route.pathname.startsWith(baseUrl.pathname) ? '/' + route.pathname.slice(baseUrl.pathname.length) : null;
  if (!entryPath || !matchPath(homePath, entryPath)) return null;

  const search = standalone ? standaloneEntrySearch(url, route) : url.searchParams;
  const param = (name: string) => search.get(name)?.trim().toLowerCase();
  const form = param('form');
  const active = getPrototypeLibrary();
  const pages = (active ? active.pages.filter(page => page.enabled).map(page => page.definition) : getConfiguredPages()).filter(acceptsCoverageEntry);
  const requested = form === 'advisor' && requirementUrlValues('form').includes(form) ? 'advisor-login' : form;
  const named = requested ? pages.find(page => page.id === requested || page.displayName?.toLowerCase() === requested) : undefined;
  const apply = param('apply');
  const firstPage = apply && requirementUrlValues('apply').includes(apply) ? getResolvedFormFlow()[0] : undefined;
  const target = named?.path ?? (firstPage && getPagePath(firstPage));
  if (!target) return null;

  const result = standalone ? new URL(url.href) : new URL(target.slice(1), baseUrl);
  result.search = search.toString();
  result.searchParams.delete('form');
  result.searchParams.delete('apply');
  if (standalone) {
    // HashRouter validates the route query while shared applicant readers
    // retain the same query on the document URL.
    result.hash = target + result.search;
  }
  return result;
}
