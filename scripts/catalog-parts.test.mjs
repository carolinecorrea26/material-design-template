import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { activeCatalog, compiledCatalog, readCatalogParts } from './catalog-parts.mjs';
import { validateIdentityCatalog } from '../src/persistence/identityCatalog.ts';
import { normalizeSiteReferences } from '../src/domain/siteIdentity.mjs';
import { readRequirementSource } from './requirement-source.mjs';
import { freshStartSource } from '../src/domain/freshStartCatalog';
const saved = () => JSON.parse(readFileSync('public/catalog/portal.json', 'utf8'));

it('assembles the same complete requirements from the filesystem and browser modules', () => {
  expect(freshStartSource()).toEqual(readRequirementSource());
});

it('keeps each Site’s rate settings and source file independent of its GI counterpart', () => {
  const { configurationValues } = compiledCatalog().data;
  for (const site of ['waepa', 'waepa-gi']) {
    const settings = configurationValues.filter(row => row.siteKey === site && row.configurationKey === 'rates.reviewed-presentation');
    expect(settings).toHaveLength(1);
    expect(settings[0].key).toBe(`rates.reviewed-presentation.${site}`);
    expect(settings[0].sourceReference).toContain(`requirements/sites/${site}/coverage/products/settings.json`);
  }
});

it('preserves every bundled record across separate entity files', () => {
  const parts = readCatalogParts();
  expect(activeCatalog()).toEqual(saved());
  const groups = {
    tpas: ['organizations', 'organizationProfiles'],
    associations: ['associations', 'associationEntities', 'associationAliases', 'associationAffiliations', 'supportProfiles'],
    sites: ['sites', 'siteEnvironmentLinks', 'siteAssociations', 'siteAssociationContexts'],
  };
  for (const [file, tables] of Object.entries(groups)) {
    const part = normalizeSiteReferences(JSON.parse(readFileSync(`public/catalog/overview/${file}.json`, 'utf8')));
    expect(Object.keys(part)).toEqual(tables);
    for (const table of tables) expect(new Set(parts.data[table].map(row => row.id))).toEqual(new Set([...part[table].map(row => row.id), ...parts.data[table].filter(row => row.sourceReference?.startsWith("requirements/")).map(row => row.id)]));
  }
  expect(() => validateIdentityCatalog(parts.data)).not.toThrow();
});

it('separates page structure from Content and keeps supporting data explicit', () => {
  const manifest = JSON.parse(readFileSync('public/catalog/manifest.json', 'utf8'));
  const pages = JSON.parse(readFileSync('public/catalog/pages/pages.json', 'utf8'));
  const content = JSON.parse(readFileSync('public/catalog/content/content.json', 'utf8'));
  expect(Object.keys(pages).sort()).toEqual(['pageSections', 'pages', 'sitePages']);
  expect(Object.keys(content).sort()).toEqual(['contentEntries', 'contentValues', 'documentDefinitions', 'siteDocuments']);
  expect(manifest.parts).toContain('shared/shared.json');
  expect(manifest.parts).toContain('evidence/evidence.json');
  expect(manifest.parts).not.toContain('portal.json');
  const tableNames = manifest.parts.flatMap(file => Object.keys(JSON.parse(readFileSync(`public/catalog/${file}`, 'utf8'))));
  expect(new Set(tableNames).size).toBe(tableNames.length);
});

it('exports portable property contracts and existing page references for handoff', () => {
  const catalog = compiledCatalog();
  const dictionaryText = readFileSync('docs/handoff/data-dictionary.json', 'utf8');
  expect(dictionaryText).not.toContain(process.cwd());
  const dictionary = JSON.parse(dictionaryText);
  expect(dictionary.tables.map(row => row.table).sort()).toEqual([...Object.keys(catalog.data), 'analyticsTags'].sort());
  const fields = dictionary.tables.find(row => row.table === 'fields');
  expect(fields.properties.find(row => row.name === 'definition').properties.some(row => row.name === 'inputType')).toBe(true);
  const maps = JSON.parse(readFileSync('docs/handoff/page-maps.json', 'utf8'));
  expect(maps.pages.map(page => page.pageKey)).toEqual(['membership', 'eligibility', 'coverage']);
  for (const page of maps.pages) for (const reference of page.references) {
    const keys = new Set(catalog.data[reference.table].map(row => row.key ?? row.id));
    expect(reference.keys.every(key => keys.has(key))).toBe(true);
  }
});

