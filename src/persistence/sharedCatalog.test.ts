import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSharedCatalogReader, prototypeCatalogData, validateSharedCatalog, type SharedCatalog } from './sharedCatalog';
import { JsonCatalogAdapter } from './jsonCatalogAdapter';
import { LocalStorageAdapter } from './localAdapter';
import { createSeedDatabase } from './seed';
import { resolvePrototypeLibrary } from '../domain/prototypeLibrary';
import { fieldCatalogRows } from '../pages/admin/library/fieldCatalogRows';
import { createPortalDataRepository } from '../repositories/portalDataRepository';
import { readLibraryCatalog, readLibraryIdentities } from '../services/libraryCatalogService';
import { freshStartSource } from '../domain/freshStartCatalog';
import { getFieldValidationRules } from '../utils/fieldValidation';

const saved = () => JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('shared JSON catalog', () => {
  it('rejects invalid component ownership or orphan composition on catalog load', () => {
    const catalog = saved();
    catalog.data.components[0].definition.role = 'unknown';
    expect(() => validateSharedCatalog(catalog)).toThrow('Invalid component role');
    catalog.data.components[0].definition.role = 'shared-piece';
    catalog.data.components[0].definition.contains = ['missing-component'];
    expect(() => validateSharedCatalog(catalog)).toThrow('Invalid component composition');
  });
  it('serves the required WAEPA referral dropdown from one shared catalog definition', () => {
    const catalog = validateSharedCatalog(saved());
    const definitions = catalog.data.fields.filter(row => row.key === 'membership-referral-source');
    expect(definitions).toHaveLength(1);
    const definition = definitions[0].definition;
    expect(definition).toMatchObject({
      inputType: 'multi-select', required: true,
      options: [{ value: 'tv', label: 'TV' }, { value: 'radio', label: 'Radio' }, { value: 'newspaper', label: 'Newspaper' }],
    });
    for (const site of ['waepa', 'waepagi']) {
      const prototype = resolvePrototypeLibrary(prototypeCatalogData(catalog), site, 'referral-catalog-test');
      const field = prototype.site.configuration.pages.find(page => page.key === 'membership')?.fields.find(row => row.key === 'membership-referral-source');
      expect(field?.included).toBe(true);
      expect(field?.definition).toMatchObject({ inputType: 'multi-select', required: true });
      const libraryField = fieldCatalogRows({ ...catalog, revision: 'referral-catalog-test' }, site).find(row => row.key === 'membership-referral-source');
      expect(libraryField?.field).toMatchObject({ inputType: 'multi-select', options: definition.options });
    }
    const validate = getFieldValidationRules(definition).validate!;
    expect(validate([])).toBe('Select at least one option.');
    expect(validate(['tv', 'radio'])).toBe(true);
  });
  it('loads the configured button colors and shapes from saved Site settings', () => {
    const data = prototypeCatalogData(validateSharedCatalog(saved()));
    for (const site of ['waepa', 'waepagi']) {
      expect(resolvePrototypeLibrary(data, site, 'button-theme-test').client.theme).toMatchObject({
        primary: '#002c85', primaryAction: { main: '#f1b435', tone: 'light' },
        buttonShape: 'standard',
      });
    }
    expect(resolvePrototypeLibrary(data, 'ama', 'button-theme-test').client.theme?.buttonShape).toBe('pill');
    expect(() => resolvePrototypeLibrary(data, 'demo', 'button-theme-test')).toThrow('Unavailable Site: demo');
  });
  it('excludes operational tables from the checked-in catalog', () => {
    const catalog = validateSharedCatalog(saved());
    expect(Object.keys(catalog.data)).not.toContain('applications');
    expect(Object.keys(catalog.data)).not.toContain('users');
  });

  it('shares edited definitions across the prototype, Library and repository with one fetch', async () => {
    const file = saved();
    const email = file.data.fields.find((row: { key: string }) => row.key === 'resume-email');
    email.definition.label = 'Shared catalog recovery email';
    const network = vi.fn<typeof fetch>().mockResolvedValue(Response.json(file));
    const read = createSharedCatalogReader(network, '/preview/');
    const base = new LocalStorageAdapter(createSeedDatabase());
    const fallback = vi.spyOn(base, 'list');
    const adapter = new JsonCatalogAdapter(base, read);
    const catalog = await read();
    const prototype = resolvePrototypeLibrary(prototypeCatalogData(catalog), 'asce', catalog.revision);
    const fields = fieldCatalogRows(catalog, 'asce');
    expect(prototype.site.configuration.pages.find(row => row.key === 'resume')?.fields.find(field => field.key === 'resume-email')?.definition.label).toBe((freshStartSource().fields.fieldDetails as { fields: { id: string; label: string }[] }).fields.find(row => row.id === 'resume-email')!.label);
    expect(fields.find(row => row.key === 'resume-email')?.field.label).toBe(prototype.site.configuration.pages.find(row => row.key === 'resume')?.fields.find(field => field.key === 'resume-email')?.definition.label);
    expect((await adapter.get('fields', email.id))?.definition.label).toBe(email.definition.label);
    const revision = await createPortalDataRepository(adapter).open(['fields']);
    expect(revision.get('fields', email.id)?.definition.label).toBe(email.definition.label);
    expect(revision.revision).toBe(catalog.revision);
    expect(fallback).not.toHaveBeenCalled();
    expect(network).toHaveBeenCalledTimes(1);
    expect(network).toHaveBeenCalledWith('/preview/catalog/portal.json', { cache: 'no-cache' });
    await expect(adapter.update('fields', email.id, { definition: email.definition })).rejects.toThrow('shared JSON catalog');
  });

  it('restores Site identities in the deployed Library from an unscoped captured catalog', async () => {
    const file: SharedCatalog = saved();
    file.data.sites = file.data.sites.filter(site => site.key !== 'asce');
    file.data.siteAssociations = file.data.siteAssociations.filter(row => row.siteKey !== 'asce');
    file.data.siteAssociationContexts = file.data.siteAssociationContexts.filter(row => row.siteId !== 'asce');
    file.data.siteEnvironmentLinks = file.data.siteEnvironmentLinks.filter(row => row.siteKey !== 'asce');
    file.data.supportProfiles = file.data.supportProfiles.filter(row => row.siteKey !== 'asce');
    const network = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(file));
    const identities = await readLibraryIdentities();
    const asce = identities.sites.find(site => site.key === 'asce');
    expect(asce?.legacyClientId).toBe('asce');
    const catalog = await readLibraryCatalog('asce');
    expect(catalog.data.sites.find(site => site.key === 'asce')).toMatchObject({
      id: asce?.id, key: asce?.key, legacyClientId: asce?.legacyClientId, hostingAssociationId: asce?.hostingAssociationId,
    });
    expect(catalog.data.pages.some(page => page.key === 'health-tele')).toBe(true);
    expect(catalog.revision).toMatch(/^local:v1:sha256:/);
    expect(await readLibraryCatalog('all')).toBe(catalog);
    expect(network).toHaveBeenCalledTimes(1);
    expect(network.mock.calls[0][0]).toBe('/catalog/portal.json');
  });

  it('loads just the enrolled Site identities once for concurrent local consumers', async () => {
    vi.stubEnv('VITE_MOCK_PLATFORM_ENABLED', 'true');
    const { sites: available, associationEntities } = saved().data;
    const sites = available.filter((site: { key: string }) => site.key !== 'asce');
    const network = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({
      data: { sites: [...sites, { ...sites[0], id: 'not-enrolled', key: 'not-enrolled' }], associationEntities },
    }));
    const [picker, builder] = await Promise.all([readLibraryIdentities(), readLibraryIdentities()]);
    expect(picker).toBe(builder);
    expect(picker.sites.map(site => site.key).sort()).toEqual(sites.map((site: {key: string}) => site.key).sort());
    expect(network).toHaveBeenCalledTimes(1);
    const [path, options] = network.mock.calls[0];
    expect(path).toBe('/api/mock/library/catalog');
    expect(JSON.parse(options?.body as string)).toEqual({ siteKey: 'all', tables: ['sites', 'associationEntities'], includeAnalytics: false });
  });

  it('fails clearly for missing, malformed or unexpected catalog data without falling back', async () => {
    const network = vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 404 }));
    const read = createSharedCatalogReader(network, '/');
    await expect(read()).rejects.toThrow('Shared JSON catalog unavailable');
    await expect(read()).rejects.toThrow();
    expect(network).toHaveBeenCalledTimes(1);
    const file = saved();
    delete file.data.fields;
    expect(() => validateSharedCatalog(file)).toThrow();
    file.data.fields = [];
    file.data.applications = [];
    expect(() => validateSharedCatalog(file)).toThrow();
  });

  it('loads a compressed standalone catalog from the document without calling fetch', async () => {
    const source = readFileSync('public/catalog/portal.json');
    const script = document.createElement('script');
    script.id = 'standalone-catalog';
    script.type = 'application/gzip';
    script.textContent = gzipSync(source).toString('base64');
    document.body.append(script);
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('No network in standalone mode'));
    vi.resetModules();
    try {
      const { readSharedCatalog } = await import('./sharedCatalog');
      const pending = readSharedCatalog();
      expect(readSharedCatalog()).toBe(pending);
      const { revision, ...catalog } = await pending;
      expect(revision).toMatch(/^local:v1:sha256:/);
      expect(JSON.stringify(catalog) === source.toString('utf8').trimEnd()).toBe(true);
      expect(network).not.toHaveBeenCalled();
    } finally {
      script.remove();
      vi.resetModules();
    }
  });

  it('accepts hosted gzip only when its uncompressed bytes match the release revision', async () => {
    const source = readFileSync('public/catalog/portal.json');
    const hash = createHash('sha256').update(source).digest('hex');
    const revision = `postgres:v1:sha256:${hash}`;
    const headers = { 'X-Portal-Catalog-Revision': revision };
    const network = vi.fn<typeof fetch>().mockResolvedValue(new Response(gzipSync(source), { headers }));
    const read = createSharedCatalogReader(network, '/', hash);
    expect((await read()).revision).toBe(revision);
    expect(network).toHaveBeenCalledWith(`/api/portal/catalog?revision=${revision}`, { cache: 'no-cache' });

    network.mockResolvedValue(new Response(gzipSync(Buffer.from('{}')), { headers }));
    await expect(createSharedCatalogReader(network, '/', hash)()).rejects.toThrow('does not match this Portal build');
  });
});
