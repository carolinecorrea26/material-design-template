// Compares current effective Sites with retained reference snapshots.
// Archived snapshots are read-only evidence from the migration.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const [mode, ...extra] = process.argv.slice(2);
if (extra.length || (mode !== undefined && mode !== '--compare')) {
  throw new Error('Use npm run golden:compare for historical captures and npm run test:fresh-start for current verification.');
}

const directory = 'golden/effective-sites';

const catalog = JSON.parse(fs.readFileSync(resolve('public/catalog/portal.json'), 'utf8'));
const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const { resolvePrototypeLibrary } = await vite.ssrLoadModule('/src/domain/prototypeLibrary.ts');
  const { effectiveSiteSnapshotTables } = await vite.ssrLoadModule('/src/persistence/catalogTables.ts');
  const data = Object.fromEntries([...new Set(effectiveSiteSnapshotTables)].map(table => [table, catalog.data[table]]));
  // The catalog hash is a build detail, not part of the resolved behavior.
  const revision = 'golden';
  const stable = value => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) : item, 2) + '\n';
  const currentKeys = new Set(catalog.data.sites.map(site => site.key));
  const baselines = new Set(fs.readdirSync(directory).filter(file => file.endsWith('.json')).map(file => file.slice(0, -5)));
  for (const { key } of catalog.data.sites) {
    const current = resolvePrototypeLibrary(data, key, revision);
    const hash = createHash('sha256').update(stable(current)).digest('hex').slice(0, 12);
    if (!baselines.has(key)) {
      console.log(`${key}: no historical reference (sha256:${hash})`);
      continue;
    }
    const baseline = JSON.parse(fs.readFileSync(`${directory}/${key}.json`, 'utf8'));
    const sections = [...new Set([...Object.keys(baseline), ...Object.keys(current)])].sort();
    const changedSections = sections.filter(section => stable(baseline[section]) !== stable(current[section]));
    const status = changedSections.length ? `changed ${changedSections.join(', ')}` : 'match';
    console.log(`${key}: ${status} (sha256:${hash})`);
  }
  const historical = [...baselines].filter(key => !currentKeys.has(key));
  for (const key of historical) console.log(`${key}: historical reference only`);
} finally { await vite.close(); }
