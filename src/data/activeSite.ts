import { canonicalSiteKey, siteKeyForLegacyClient } from '../domain/siteIdentity.mjs';
import { getPrototypeLibrary } from "../domain/prototypeLibrary";
import { siteUsesRequirementFields } from '../domain/requirementFields';
import type { Site } from '../persistence/types';
import type { SiteId } from "./model";
import {
  getEffectiveSiteConfig,
  getSite,
} from "../repositories/sites";
import { detachedSiteRepository } from "../repositories/staticSiteAdapter";

const SITE_QUERY_PARAM = "site";
const LEGACY_CLIENT_QUERY_PARAM = "client";
const SITE_STORAGE_KEY = "activeSiteId";
const LEGACY_CLIENT_STORAGE_KEY = "activeClientId";
const DEFAULT_SITE_ID: SiteId = "demo";

/** Bootstrap supplies the loaded catalog's active Sites. Detached historical
 * examples retain their compatibility registry until a revision is installed. */
export function resolveSiteId(availableSites?: readonly Pick<Site, 'key' | 'legacyClientId'>[]): SiteId {
  if (availableSites && availableSites.length === 0) throw new Error('The shared catalog has no active Sites.');
  const available = (key: string) => availableSites
    ? availableSites.some(site => site.key === key)
    : siteUsesRequirementFields(key) || !!getSite(key);
  const clientSiteKey = (alias: string | null) => availableSites
    ? siteKeyForLegacyClient(availableSites, alias)
    : alias ? detachedSiteRepository.getSiteIdForClientAlias(alias) : undefined;
  const params = new URLSearchParams(window.location.search);
  const activeBuild = getPrototypeLibrary()?.site.siteKey;
  if (activeBuild && (!availableSites || available(activeBuild))) return activeBuild;
  const requestedValue = params.get(SITE_QUERY_PARAM);
  const requestedSite = requestedValue ? canonicalSiteKey(requestedValue) : null;
  if (requestedSite && available(requestedSite)) {
    if (requestedValue !== requestedSite && window.location.protocol !== 'file:') {
      const url = new URL(window.location.href);
      url.searchParams.set(SITE_QUERY_PARAM, requestedSite);
      window.history.replaceState(window.history.state, '', url);
    }
    window.sessionStorage.setItem(SITE_STORAGE_KEY, requestedSite);
    return requestedSite;
  }

  const clientAlias = params.get(LEGACY_CLIENT_QUERY_PARAM);
  const clientSite = clientSiteKey(clientAlias);
  if (clientAlias && clientSite && available(clientSite)) {
    window.sessionStorage.setItem(SITE_STORAGE_KEY, clientSite);
    window.sessionStorage.setItem(LEGACY_CLIENT_STORAGE_KEY, clientAlias);
    return clientSite;
  }

  const storedValue = window.sessionStorage.getItem(SITE_STORAGE_KEY);
  const storedSiteId = storedValue ? canonicalSiteKey(storedValue) : null;
  if (storedSiteId && available(storedSiteId)) return storedSiteId;

  const storedClientSite = clientSiteKey(window.sessionStorage.getItem(LEGACY_CLIENT_STORAGE_KEY));
  if (storedClientSite && available(storedClientSite)) return storedClientSite;

  const fallback = availableSites?.[0]?.key ?? DEFAULT_SITE_ID;
  if (availableSites) window.sessionStorage.setItem(SITE_STORAGE_KEY, fallback);
  return fallback;
}

export function getActiveSite() {
  return getSite(resolveSiteId())!;
}

export function getActiveSiteConfiguration() {
  return getEffectiveSiteConfig(resolveSiteId());
}
