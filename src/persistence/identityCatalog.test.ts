import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateSharedCatalog } from './sharedCatalog';
import type { SharedCatalog } from './sharedCatalog';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

const saved = (): SharedCatalog => readSharedCatalogFile();

describe('identity authoring files and contracts', () => {

  it.each([
    ['string boolean', (d: SharedCatalog['data']) => { d.siteAssociations[0].enabled = 'true' as never; }, 'enabled'],
    ['string number', (d: SharedCatalog['data']) => { d.associations[0].position = '0' as never; }, 'position'],
    ['fractional order', (d: SharedCatalog['data']) => { d.associations[0].position = 1.5; }, 'position'],
    ['unsafe display ID', (d: SharedCatalog['data']) => { d.associationEntities[0].displayId = Number.MAX_SAFE_INTEGER + 1; }, 'displayId'],
    ['null identity', (d: SharedCatalog['data']) => { d.associationEntities[0].organizationId = null as never; }, 'organizationId'],
    ['date type', (d: SharedCatalog['data']) => { d.associationEntities[0].createdAt = 123 as never; }, 'createdAt'],
    ['invalid enum', (d: SharedCatalog['data']) => { d.associationEntities[0].kind = 'client' as never; }, 'kind'],
    ['nested boolean', (d: SharedCatalog['data']) => { d.organizationProfiles[0].definition.provisional = 'true' as never; }, 'provisional'],
    ['nested address', (d: SharedCatalog['data']) => { d.supportProfiles[0].definition.address = 'address' as never; }, 'address'],
    ['unknown property', (d: SharedCatalog['data']) => { Object.assign(d.associationEntities[0], { tpaId: 'wrong-column' }); }, 'tpaId'],
    ['legacy identity collection', (d: SharedCatalog['data']) => { Object.assign(d, { clients: [] }); }, 'unexpected snapshot tables'],
    ['legacy scope', (d: SharedCatalog['data']) => { d.configurationValues[0].scope = 'client' as never; }, 'canonical Association references'],
    ['duplicate key', (d: SharedCatalog['data']) => { d.associationEntities[1].key = d.associationEntities[0].key; }, 'unique identities'],
    ['missing reference', (d: SharedCatalog['data']) => { d.associationEntities[0].organizationId = 'missing'; }, 'existing organizations.id'],
    ['missing Site owner', (d: SharedCatalog['data']) => { d.sites[0].hostingAssociationId = 'unknown'; }, 'existing associationEntities.id'],
    ['cross-association ownership', (d: SharedCatalog['data']) => {
      const association = d.associations.find(a => a.key === d.siteAssociations[0].associationKey)!;
      association.hostingAssociationKey = d.associationEntities.find(entity => entity.key !== association.hostingAssociationKey)!.key;
    }, 'owned by the Site hosting Association'],
    ['inconsistent scope', (d: SharedCatalog['data']) => { d.supportProfiles[0].scope = 'global'; }, 'consistent global/association/site scope'],
    ['unresolved alias', (d: SharedCatalog['data']) => { d.associationAliases[0].associationId = null; }, 'resolved association'],
  ])('rejects %s at the browser catalog boundary', (_label, mutate, message) => {
    const catalog = saved();
    mutate(catalog.data);
    expect(() => validateSharedCatalog(catalog)).toThrow(message);
  });

  it('keeps source-only identities and nullable metadata without inventing relationships', () => {
    const catalog = saved();
    expect(catalog.data.associationAliases.some(a => a.state === 'source-only' && a.associationId === null)).toBe(true);
    expect(catalog.data.associationEntities[0].providedBy).toBeNull();
    expect(() => validateSharedCatalog(catalog)).not.toThrow();
  });
});
