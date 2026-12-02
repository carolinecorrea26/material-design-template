// Compares current effective Sites with retained reference snapshots.
// Use --check to require equality, --write to record a baseline, or --report
// to inventory changed sections without promoting the current values.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const directory = 'golden/effective-sites';
const [mode] = process.argv.slice(2);
if (!['--compare', '--check', '--write', '--report'].includes(mode)) throw new Error('Pass --compare, --check, --write or --report.');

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
  if (mode === '--write') fs.mkdirSync(directory, { recursive: true });
  const baselines = new Set(fs.existsSync(directory) ? fs.readdirSync(directory)
    .filter(file => file.endsWith('.json')).map(file => file.slice(0, -5)) : []);
  const differences = [];
  const evidence = [];
  for (const { key } of catalog.data.sites) {
    const text = stable(resolvePrototypeLibrary(data, key, revision));
    const file = `${directory}/${key}.json`;
    let status = 'recorded';
    if (mode === '--write') {
      fs.writeFileSync(file, text);
    } else {
      const previous = baselines.has(key) ? fs.readFileSync(file, 'utf8') : undefined;
      status = previous === undefined ? 'missing reference' : previous === text ? 'match' : 'changed';
      if (status !== 'match') differences.push(key);
      if (mode === '--report') {
        const baseline = previous === undefined ? null : JSON.parse(previous);
        const current = JSON.parse(text);
        const changedSections = baseline ? [...new Set([...Object.keys(baseline), ...Object.keys(current)])].filter(section => stable(baseline[section]) !== stable(current[section])) : [];
        evidence.push({ site: key, status, sha256: createHash('sha256').update(text).digest('hex'), reference: baseline ? file : null, changedSections });
      }
    }
    const hash = createHash('sha256').update(text).digest('hex').slice(0, 12);
    console.log(`${key}: ${status} (sha256:${hash})`);
  }
  const historical = [...baselines].filter(key => !currentKeys.has(key));
  for (const key of historical) console.log(`${key}: historical reference only`);
  if (mode === '--report') fs.writeFileSync('docs/project-review/effective-site-delta-evidence.json', stable({
    scope: 'Effective projection section comparison. Changed sections and missing references await policy reconciliation before new golden snapshots are accepted.',
    evidence,
    historical,
  }));
  if (mode === '--check' && differences.length) {
    throw new Error(`Effective Sites differ from their references: ${differences.join(', ')}`);
  }
} finally { await vite.close(); }
