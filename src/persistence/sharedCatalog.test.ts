import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSharedCatalogReader, prototypeCatalogData, validateSharedCatalog } from './sharedCatalog';
import { JsonCatalogAdapter } from './jsonCatalogAdapter';
import { LocalStorageAdapter } from './localAdapter';
import { createSeedDatabase } from './seed';
import { resolveCompiledPrototypeLibrary, resolvePrototypeLibrary } from '../domain/prototypeLibrary';
import { fieldCatalogRows } from '../pages/admin/library/fieldCatalogRows';
import { createPortalDataRepository } from '../repositories/portalDataRepository';
import { readLibraryCatalog, readLibraryIdentities } from '../services/libraryCatalogService';
import { freshStartSource, withFreshStartCatalog } from '../domain/freshStartCatalog';
import { getFieldValidationRules } from '../utils/fieldValidation';
import { readSharedCatalogFile } from '../test/sharedCatalogFile';

const saved = () => readSharedCatalogFile();
// The uncompiled file the server returns; the shared reader compiles it.
const deployed = () => JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));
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
    for (const site of ['waepa', 'waepa-gi']) {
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
    for (const site of ['waepa', 'waepa-gi']) {
      expect(resolvePrototypeLibrary(data, site, 'button-theme-test').client.theme).toMatchObject({
        primary: '#0d3fa5', primaryAction: { main: '#f1b435', tone: 'light' },
        buttonShape: 'standard',
      });
    }
    expect(resolvePrototypeLibrary(data, 'ama', 'button-theme-test').client.theme?.buttonShape).toBe('pill');
    expect(() => resolvePrototypeLibrary(data, 'demo', 'button-theme-test')).toThrow('Unavailable Site: demo');
  });
  const catalog = validateSharedCatalog(saved());
  it('excludes operational tables from the checked-in catalog', () => {
    expect(Object.keys(catalog.data)).not.toContain('applications');
    expect(Object.keys(catalog.data)).not.toContain('users');
  });

  // A single published revision is reused for resolving each enrolled Site.
  let compiled: ReturnType<typeof withFreshStartCatalog<ReturnType<typeof prototypeCatalogData>>> | undefined;
  it.each(catalog.data.sites.map(site => site.key))('resolves %s through the shared prototype projection', siteKey => {
    compiled ??= withFreshStartCatalog(prototypeCatalogData(catalog), undefined, catalog.siteScope);
    const prototype = resolveCompiledPrototypeLibrary(compiled, siteKey, 'json-test');
    expect(prototype.site.siteKey).toBe(siteKey);
    expect(prototype.pages.some(page => page.enabled)).toBe(true);
    const eligibilityOrder = ['birth-date', 'zip-postal-code', 'state-province'];
    const quoteOrder = prototype.fieldSurfaces.quoteInputs.mapping.fields.map(field => field.id).filter(key => eligibilityOrder.includes(key));
    expect(quoteOrder).toEqual(eligibilityOrder.filter(key => quoteOrder.includes(key)));
    expect(prototype.site.configuration.pages.find(page => page.key === 'eligibility')?.fields.filter(field => eligibilityOrder.includes(field.key)).map(field => field.key)).toEqual(eligibilityOrder);
  });

  it('shares edited definitions across the prototype, Library and repository with one fetch', async () => {
    const file = deployed();
    // A stored row the compiler passes through; reviewed fields come from requirements.
    const stored = file.data.fields.find((row: { key: string }) => row.key === 'disability-carrier');
    stored.definition.label = 'Shared catalog disability carrier';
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
    expect((await adapter.get('fields', stored.id))?.definition.label).toBe(stored.definition.label);
    const revision = await createPortalDataRepository(adapter).open(['fields']);
    expect(revision.get('fields', stored.id)?.definition.label).toBe(stored.definition.label);
    expect(revision.revision).toBe(catalog.revision);
    expect(fallback).not.toHaveBeenCalled();
    expect(network).toHaveBeenCalledTimes(1);
    expect(network).toHaveBeenCalledWith('/preview/catalog/portal.json', { cache: 'no-cache' });
    await expect(adapter.update('fields', stored.id, { definition: stored.definition })).rejects.toThrow('shared JSON catalog');
  });

  it('uses the static catalog in the deployed Library without a mock API or database', async () => {
    const network = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(deployed()));
    const catalog = await readLibraryCatalog('asce');
    expect(catalog.data.pages.some(page => page.key === 'health-tele')).toBe(true);
    expect(catalog.revision).toMatch(/^local:v1:sha256:/);
    expect(await readLibraryCatalog('all')).toBe(catalog);
    expect(network).toHaveBeenCalledTimes(1);
    expect(network.mock.calls[0][0]).toBe('/catalog/portal.json');
  });

  it('loads just the enrolled Site identities once for concurrent local consumers', async () => {
    vi.stubEnv('VITE_MOCK_PLATFORM_ENABLED', 'true');
    const { sites, associationEntities, organizations, organizationProfiles } = saved().data;
    const network = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({
      data: { sites: [...sites, { ...sites[0], id: 'not-enrolled', key: 'not-enrolled' }], associationEntities, organizations, organizationProfiles },
    }));
    const [picker, builder] = await Promise.all([readLibraryIdentities(), readLibraryIdentities()]);
    expect(picker).toBe(builder);
    expect(picker.sites.map(site => site.key).sort()).toEqual(sites.map((site: {key: string}) => site.key).sort());
    expect(picker.organizations).toEqual(organizations);
    expect(picker.organizationProfiles).toEqual(organizationProfiles);
    expect(network).toHaveBeenCalledTimes(1);
    const [path, options] = network.mock.calls[0];
    expect(path).toBe('/api/mock/library/catalog');
    expect(JSON.parse(options?.body as string)).toEqual({ siteKey: 'all', tables: ['sites', 'associationEntities', 'organizations', 'organizationProfiles'], includeAnalytics: false });
  });

  it('shares requests, retries a failed fetch and reuses the successful revision', async () => {
    const network = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(Response.json(deployed()));
    const read = createSharedCatalogReader(network, '/');
    const first = read();
    expect(read()).toBe(first);
    await expect(first).rejects.toThrow('Shared JSON catalog unavailable (503).');

    const retry = read();
    expect(read()).toBe(retry);
    const catalog = await retry;
    expect(catalog.revision).toMatch(/^local:v1:sha256:/);
    expect(await read()).toBe(catalog);
    expect(network).toHaveBeenCalledTimes(2);
  });

  it('fails clearly for missing, malformed or unexpected catalog data without falling back', async () => {
    const network = vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 404 }));
    const read = createSharedCatalogReader(network, '/');
    await expect(read()).rejects.toThrow('Shared JSON catalog unavailable');
    expect(network).toHaveBeenCalledTimes(1);
    const file = saved();
    delete file.data.fields;
    expect(() => validateSharedCatalog(file)).toThrow();
    file.data.fields = [];
    file.data.applications = [];
    expect(() => validateSharedCatalog(file)).toThrow();
  });
});
