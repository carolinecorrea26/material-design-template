import { describe, expect, it } from 'vitest';
import { canonicalSiteKey, formerSiteKeys, normalizeSiteReferences } from './siteIdentity.mjs';
import { getSite } from '../data';
import { detachedSiteRepository } from "../repositories/staticSiteAdapter";
import { getLibrarySelection } from '../pages/admin/library/LibrarySiteSelector';
import { resolveSiteId } from '../data/activeSite';

const { siteEntities } = detachedSiteRepository;

describe('main Site identity and old references', () => {
  it('uses client names for main sites and preserves distinct variants', () => {
    expect(siteEntities.map(row => row.id)).toEqual(expect.arrayContaining(['asce', 'waepa', 'waepagi', 'ama', 'abe', 'csea']));
    expect(siteEntities.some(row => row.id.endsWith('-default') || row.id === 'waepa-standard')).toBe(false);
    expect(canonicalSiteKey('waepa-standard')).toBe('waepa');
    expect(canonicalSiteKey('waepa-gi')).toBe('waepagi');
    expect(canonicalSiteKey('custom-client-default')).toBe('custom-client-default');
  });
  it('accepts legacy bookmarks and saved active site selections', () => {
    expect(getSite('asce-default')?.id).toBe('asce');
    expect(getLibrarySelection(new URLSearchParams('site=waepa-standard'))).toBe('waepa');
    sessionStorage.setItem('activeSiteId', 'asce-default');
    expect(resolveSiteId()).toBe('asce');
    sessionStorage.removeItem('activeSiteId');
  });
  it('renames the old AVMA Site while keeping its shared Association identities', () => {
    const old = {
      sites: [{ id: 'avma', key: 'avma', hostingAssociationId: 'avma' }],
      associationEntities: [{ id: 'avma', key: 'avma' }],
      rider: { key: 'rider.avma.r44' },
      draft: { siteKey: 'avma', baseRevision: 'avma:original' },
      siteScope: ['avma', 'avmalifetrustgrad'],
    };
    expect(normalizeSiteReferences(old)).toEqual({
      ...old, sites: [{ ...old.sites[0], id: 'avmalifetrust', key: 'avmalifetrust' }],
      draft: { ...old.draft, siteKey: 'avmalifetrust' },
      siteScope: ['avmalifetrust', 'avmalifetrustgrad'],
    });
    expect(getSite('avma')?.id).toBe('avmalifetrust');
    expect(getLibrarySelection(new URLSearchParams('site=avma'))).toBe('avmalifetrust');
  });
  it.each([['ama-gi', 'amagi', 'ama'], ['waepa-gi', 'waepagi', 'waepa']])('preserves the %s bookmark and related saved identities', (former, current, association) => {
    expect(canonicalSiteKey(former)).toBe(current);
    expect(formerSiteKeys(current)).toEqual([former]);
    const saved = {
      sites: [{ id: former, key: former, hostingAssociationId: association, legacyClientId: current }],
      draft: { siteKey: former, configurationKey: `${former}.coverage`, sourceReference: `prototype:${former}.coverage` },
      prototypeHeads: { [former]: { uat: 'release-1' } },
      review: { key: `coverage-review.${former}.enrollment`, value: { siteKey: former, id: `coverage-review.${former}.enrollment` } },
    };
    expect(normalizeSiteReferences(saved)).toEqual({
      sites: [{ ...saved.sites[0], id: current, key: current }],
      draft: { ...saved.draft, siteKey: current, configurationKey: `${current}.coverage` },
      prototypeHeads: { [current]: { uat: 'release-1' } },
      review: { key: `coverage-review.${current}.enrollment`, value: { siteKey: current, id: `coverage-review.${current}.enrollment` } },
    });
    expect(getLibrarySelection(new URLSearchParams({ site: former }))).toBe(current);
  });
  it('normalizes relationship and draft references without mutating their source or revision evidence', () => {
    const old = { siteKey: 'asce-default', sites: [{ id: 'asce-default', key: 'asce-default' }], assignment: { key: 'draft.asce-default.membership.first-name', siteId: 'asce-default' }, heads: { 'waepa-standard': 'release-1' }, sourceReference: 'asce-default.original-source', revision: 'asce-default.original-revision', source: 'asce-default', recipient: 'asce-default.member@example.invalid', values: { 'first-name': 'asce-default' }, accounts: { 'asce-default': { username: 'asce-default' } } };
    const next = normalizeSiteReferences(old);
    expect(next.siteKey).toBe('asce');
    expect(next.sites).toEqual([{ id: 'asce', key: 'asce' }]);
    expect(next.assignment).toEqual({ key: 'draft.asce.membership.first-name', siteId: 'asce' });
    expect(next.heads).toEqual({ waepa: 'release-1' });
    expect(next.sourceReference).toBe(old.sourceReference);
    expect(next.revision).toBe(old.revision);
    expect(next.source).toBe(old.source);
    expect(next.recipient).toBe(old.recipient);
    expect(next.values).toEqual(old.values);
    expect(next.accounts).toEqual(old.accounts);
    expect(old.siteKey).toBe('asce-default');
    expect(normalizeSiteReferences(next)).toEqual(next);
  });
  it('refuses conflicting saved references instead of overwriting a release head', () => {
    expect(() => normalizeSiteReferences({ heads: { 'asce-default': 'release-1', asce: 'release-2' } })).toThrow('Conflicting old and current Site identities');
  });
});
