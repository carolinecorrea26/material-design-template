import { canonicalSiteKey, formerSiteKeys } from '../domain/siteIdentity.mjs';

function siteStorageKeys(keyFor: (site: string) => string, site: string) {
  const key = canonicalSiteKey(site);
  return [key, ...formerSiteKeys(key)].map(keyFor);
}

export function readSiteSessionStorage(keyFor: (site: string) => string, site: string) {
  return siteStorageKeys(keyFor, site).map(key => sessionStorage.getItem(key)).find(value => value !== null) ?? null;
}

export function clearSiteSessionStorage(keyFor: (site: string) => string, site: string) {
  siteStorageKeys(keyFor, site).forEach(key => sessionStorage.removeItem(key));
}
