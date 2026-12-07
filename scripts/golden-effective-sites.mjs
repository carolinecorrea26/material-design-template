import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import renamedSites from '../src/domain/renamedSiteKeys.json' with { type: 'json' };

const baselinePath = 'golden/effective-site-baseline.json';
const historicalDirectory = 'golden/effective-sites';
const catalogPath = 'public/catalog/portal.json';
const metadata = new Set(['provenance', 'sourceReference', 'sourceReferences', 'providedBy', 'displayId', 'createdAt', 'updatedAt']);

function stable(value, excluded = new Set()) {
  return JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().filter(key => !excluded.has(key)).map(key => [key, item[key]]))
    : item, 2) + '\n';
}
const fingerprint = text => createHash('sha256').update(text).digest('hex');

/** Compact regression evidence from the installed projection. Array order and
 * authored values, including legal document revisions, remain significant. */
export function effectiveSiteBaseline(library) {
  const { products: productPolicies, pages: pagePolicies, content: _content, issues: _issues, ...policies } = library.site.configuration;
  const pages = library.pages.filter(row => row.definition.flow !== 'internal');
  const pageKeys = new Set(pages.map(row => row.key));
  const { pages: pageCopy, ...content } = library.content;
  const sections = {
    identity: { client: library.clientIdentity, association: library.associationContext },
    application: {
      pages, policies: pagePolicies.filter(page => pageKeys.has(page.key)),
      fields: library.fields, collections: library.fieldCollections, surfaces: library.fieldSurfaces,
    },
    coverage: { products: library.products, applicants: library.site.products, policies: productPolicies },
    content: { ...content, pages: Object.fromEntries(Object.entries(pageCopy).filter(([key]) => pageKeys.has(key))) },
    configuration: { settings: library.settings, policies },
  };
  return {
    association: library.site.hostingAssociationKey,
    template: library.client.features.defaultTemplate,
    applicationPages: pages.filter(page => page.enabled && page.definition.flow === 'application')
      .map(({ key, requirement }) => ({ key, requirement })),
    products: library.products.map(({ id, applicants, riders }) => ({ id, applicants, riders: (riders ?? []).map(rider => rider.id) })),
    fingerprints: Object.fromEntries(Object.entries(sections).map(([section, value]) => [section, fingerprint(stable(value, metadata))])),
  };
}

export function compareEffectiveSiteBaselines(previous, current) {
  return [...new Set([...Object.keys(previous), ...Object.keys(current)])].sort().map(site => {
    const before = previous[site];
    const after = current[site];
    if (!before || !after) return { site, status: before ? 'no longer enrolled' : 'missing baseline', changedSections: [] };
    const changedSections = Object.keys({ ...before.fingerprints, ...after.fingerprints }).sort().filter(key => before.fingerprints[key] !== after.fingerprints[key]);
    return { site, status: stable(before) === stable(after) ? 'match' : 'changed', changedSections };
  });
}

function reportHistorical(siteKeys, project) {
  const keys = new Set(siteKeys);
  const references = new Set(fs.readdirSync(historicalDirectory).filter(file => file.endsWith('.json')).map(file => file.slice(0, -5)));
  const formerReferences = new Map(Object.entries(renamedSites)
    .filter(([former, site]) => !site.sharedAssociationKey && references.has(former))
    .map(([former, site]) => [site.key, former]));
  const evidence = siteKeys.map(key => {
    const text = stable(project(key));
    const referenceKey = references.has(key) ? key : formerReferences.get(key);
    if (referenceKey) keys.add(referenceKey);
    const reference = referenceKey ? `${historicalDirectory}/${referenceKey}.json` : null;
    const previous = reference && fs.readFileSync(reference, 'utf8');
    const baseline = previous && JSON.parse(previous);
    const current = JSON.parse(text);
    const changedSections = baseline ? [...new Set([...Object.keys(baseline), ...Object.keys(current)])]
      .filter(section => stable(baseline[section]) !== stable(current[section])) : [];
    const status = !previous ? 'missing reference' : previous === text ? 'match' : 'changed';
    const sha256 = fingerprint(text);
    console.log(`${key}: ${status} (sha256:${sha256.slice(0, 12)})`);
    return { site: key, status, sha256, reference, changedSections };
  });
  const historical = [...references].filter(key => !keys.has(key));
  for (const key of historical) console.log(`${key}: historical reference only`);
  fs.writeFileSync('docs/project-review/effective-site-delta-evidence.json', stable({
    scope: 'Historical comparison of serialized effective Sites, including metadata. Current regression baselines are recorded separately in golden/effective-site-baseline.json.',
    evidence, historical,
  }));
}

async function run(mode) {
  if (!['--compare', '--check', '--write', '--report'].includes(mode)) throw new Error('Pass --compare, --check, --write or --report.');
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
  try {
    const { resolvePrototypeLibrary } = await vite.ssrLoadModule('/src/domain/prototypeLibrary.ts');
    const { prototypeCatalogData, validateSharedCatalog } = await vite.ssrLoadModule('/src/persistence/sharedCatalog.ts');
    const catalog = validateSharedCatalog(JSON.parse(fs.readFileSync(catalogPath, 'utf8')));
    const data = prototypeCatalogData(catalog);
    if (mode === '--report') {
      // Replay the original projection shape against the retained snapshots.
      const { components: _components, ...historicalData } = data;
      reportHistorical(catalog.data.sites.map(site => site.key), key => resolvePrototypeLibrary(historicalData, key, 'golden'));
      return;
    }
    const { compileEnrolledSiteIdentities } = await vite.ssrLoadModule('/src/domain/requirementApplicationCatalog.mjs');
    const { freshStartSource } = await vite.ssrLoadModule('/src/domain/freshStartCatalog.ts');
    const identities = compileEnrolledSiteIdentities(data, freshStartSource(), catalog.siteScope);
    const sites = identities.sites.filter(site => site.status === 'active' && !site.deletedAt);
    if (!sites.length) throw new Error('The shared catalog has no active Sites.');
    const current = Object.fromEntries(sites.map(({ key }) => [key, effectiveSiteBaseline(resolvePrototypeLibrary(identities, key, 'golden', undefined, catalog.siteScope))]));
    if (mode === '--write') {
      fs.writeFileSync(baselinePath, stable({ formatVersion: 1, sites: current }));
      console.log(`Recorded ${sites.length} effective Sites in ${baselinePath}.`);
      return;
    }
    const baseline = fs.existsSync(baselinePath) ? JSON.parse(fs.readFileSync(baselinePath, 'utf8')) : { formatVersion: 1, sites: {} };
    if (baseline.formatVersion !== 1 || !baseline.sites || Array.isArray(baseline.sites)) throw new Error(`Invalid baseline: ${baselinePath}.`);
    const results = compareEffectiveSiteBaselines(baseline.sites, current);
    for (const { site, status, changedSections } of results) {
      console.log(`${site}: ${status}${changedSections.length ? ` (${changedSections.join(', ')})` : ''}`);
    }
    const differences = results.filter(result => result.status !== 'match');
    if (mode === '--check' && differences.length) throw new Error(`Effective Site baselines differ: ${differences.map(difference => difference.site).join(', ')}.`);
  } finally {
    await vite.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await run(process.argv[2]);
