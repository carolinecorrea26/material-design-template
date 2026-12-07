import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { resolveSiteId } from './activeSite';
import { freshStartSource } from '../domain/freshStartCatalog';
import { installPrototypeLibrary, resolvePrototypeLibrary } from '../domain/prototypeLibrary';
import { compileEnrolledSiteIdentities } from '../domain/requirementApplicationCatalog.mjs';
import { prototypeCatalogData, validateSharedCatalog } from '../persistence/sharedCatalog';

const catalog = validateSharedCatalog(JSON.parse(readFileSync('public/catalog/portal.json', 'utf8')));
const available = catalog.data.sites.filter(site => site.status === 'active' && !site.deletedAt);

beforeEach(() => { installPrototypeLibrary(null); sessionStorage.clear(); window.history.replaceState(null, '', '/'); });
afterEach(() => { installPrototypeLibrary(null); sessionStorage.clear(); window.history.replaceState(null, '', '/'); });

it.each(['/', '/admin-center', '/admin-center/library?site=all'])('boots %s from an available catalog Site in a fresh browser', path => {
  window.history.replaceState(null, '', path);
  const siteKey = resolveSiteId(available);
  expect(siteKey).toBe(available[0].key);
  expect(sessionStorage.getItem('activeSiteId')).toBe(siteKey);
  const library = resolvePrototypeLibrary(prototypeCatalogData(catalog), siteKey, 'test:startup');
  installPrototypeLibrary(library);
  expect(resolveSiteId()).toBe(siteKey);
  expect(library.site.siteKey).toBe(siteKey);
});

it('retains enrolled Site links and canonicalizes supported Site and client aliases', () => {
  for (const [query, expected] of [['site=amagi', 'amagi'], ['site=asce-default', 'asce'], ['client=waepagi', 'waepagi'], ['client=avma', 'avmalifetrust'], ['client=amagi', 'amagi'], ['site=asce&client=waepa', 'asce']]) {
    sessionStorage.clear();
    window.history.replaceState(null, '', `/?${query}`);
    expect(resolveSiteId(available)).toBe(expected);
    expect(sessionStorage.getItem('activeSiteId')).toBe(expected);
  }
});

it.each([['ama-gi', 'amagi'], ['waepa-gi', 'waepagi']])('rewrites the %s prototype bookmark to its Site acronym', (former, current) => {
  window.history.replaceState(null, '', `/?site=${former}&dev#details`);
  expect(resolveSiteId(available)).toBe(current);
  expect(window.location.search).toBe(`?site=${current}&dev=`);
  expect(window.location.hash).toBe('#details');
  expect(sessionStorage.getItem('activeSiteId')).toBe(current);
});

it.each(['site=demo', 'site=abe', 'site=missing-site', 'client=csea'])('ignores unavailable entry %s and stale saved Site identities', query => {
  const scoped = available.filter(site => !['abe', 'csea'].includes(site.key));
  sessionStorage.setItem('activeSiteId', 'abe');
  sessionStorage.setItem('activeClientId', 'csea');
  window.history.replaceState(null, '', `/?${query}`);
  expect(resolveSiteId(scoped)).toBe(scoped[0].key);
  expect(sessionStorage.getItem('activeSiteId')).toBe(scoped[0].key);
});

it.each(['site=retired-site', 'client=retired-client', ''])('excludes captured-only Sites from startup selection (%s)', query => {
  const asce = available.find(site => site.key === 'asce')!;
  const capturedOnly = { ...asce, id: 'retired-site', key: 'retired-site', legacyClientId: 'retired-client' };
  const data = { sites: [capturedOnly], associationEntities: catalog.data.associationEntities };
  const enrolled = compileEnrolledSiteIdentities(data, freshStartSource(), ['retired-site', 'asce']);
  expect(enrolled.sites.map(site => site.key)).toEqual(['asce']);
  window.history.replaceState(null, '', `/?${query}`);
  sessionStorage.setItem('activeSiteId', 'retired-site');
  sessionStorage.setItem('activeClientId', 'retired-client');
  expect(resolveSiteId(enrolled.sites)).toBe('asce');
});

it('retains an available saved Site and follows a different catalog without a real-Site allowlist', () => {
  sessionStorage.setItem('activeSiteId', 'asce-default');
  expect(resolveSiteId(available)).toBe('asce');
  const scoped = [{ key: 'synthetic-second', legacyClientId: 'synthetic-2' }, { key: 'synthetic-first', legacyClientId: 'synthetic-1' }];
  expect(resolveSiteId(scoped)).toBe('synthetic-second');
  window.history.replaceState(null, '', '/?site=synthetic-first');
  expect(resolveSiteId(scoped)).toBe('synthetic-first');
  window.history.replaceState(null, '', '/?client=synthetic-2');
  expect(resolveSiteId(scoped)).toBe('synthetic-second');
  expect(sessionStorage.getItem('activeClientId')).toBe('synthetic-2');
  sessionStorage.removeItem('activeSiteId');
  window.history.replaceState(null, '', '/');
  expect(resolveSiteId([...scoped].reverse())).toBe('synthetic-second');
});

it('does not substitute a parked Site when the catalog has no active Sites', () => {
  expect(() => resolveSiteId([])).toThrow('no active Sites');
  expect(sessionStorage.getItem('activeSiteId')).toBeNull();
});
