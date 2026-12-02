// Indexes retained review evidence against current Site and questionnaire assignments.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { canonicalSiteKey } from '../src/domain/siteIdentity.mjs';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const mcr = read('src/migration/sources/mcr-v78.json');
const crosswalk = read('docs/project-review/step1-requirement-crosswalk.json');
const health = read('src/migration/sources/health-forms-questions.json');
const { data } = read('public/catalog/portal.json');
if (crosswalk.inputs.workbookSha256 !== mcr.sha256) throw new Error('The retained crosswalk does not cite the captured MCR revision.');

const authored = ['abe-final-review.json', 'step1-review-queue.json'];
for (const file of [mcr, health]) {
  if (createHash('sha256').update(readFileSync(file.workbook)).digest('hex') !== file.sha256) throw new Error(`Current workbook differs from the capture: ${file.workbook}`);
}

const rowTables = new Map(Object.entries(data).map(([table, rows]) => [table, new Set(rows.map(row => row.key))]));
const workbookCells = new Set(mcr.cells.map(({ sheet, cell }) => `${sheet}!${cell}`));
const siteEvidence = data.sites.map(({ key }) => {
  const original = crosswalk.scope.businessSiteKeys.find(site => canonicalSiteKey(site) === key) ?? null;
  const byArea = {};
  for (const record of crosswalk.requirements) {
    if (!original || !record.scope.siteKeys.includes(original) || !record.sourceReferences.length) continue;
    const area = byArea[record.area] ??= { rows: 0, dispositions: {}, recordsWithRetainedOwnerKeys: 0, recordsToReconcile: [] };
    area.rows++;
    area.dispositions[record.disposition] = (area.dispositions[record.disposition] ?? 0) + 1;
    const retainsOwners = record.executionOwners.length > 0 && record.executionOwners.every(owner => rowTables.get(owner.table)?.has(owner.key));
    if (retainsOwners) area.recordsWithRetainedOwnerKeys++;
    if (record.disposition === 'review-pending' || record.executionOwners.length && !retainsOwners) area.recordsToReconcile.push(record.id);
  }
  const source = `requirements/parked/sites/${key}/products.json`;
  const productRecords = read(source);
  return {
    site: key,
    historicalScope: original,
    historicalCoverage: original ? 'retained-scope-requires-current-reconciliation' : 'no-distinct-site-scope',
    areas: byArea,
    currentProductSource: source,
    plannedRequirements: (productRecords.plannedRequirements ?? []).map(({ id, source }) => ({ id, source })),
  };
});

const assignments = new Map();
const kinds = new Set(data.configurationDefinitions.filter(row => row.definition.target?.kind === 'site-health-questionnaires').map(row => row.key));
for (const row of data.configurationValues.filter(row => kinds.has(row.configurationKey))) {
  const { pageId, variants = [] } = row.value;
  const storedPageRequirement = data.sitePages.find(page => page.siteKey === row.siteKey && page.pageKey === pageId)?.requirement ?? null;
  for (const variant of variants) for (const item of variant.items ?? []) {
    for (const reference of item.sourceReferences ?? []) {
      const match = /^health_forms_questions\.xlsx#Health questions![A-Z]+(\d+)(?::[A-Z]+(\d+))?$/.exec(reference);
      if (!match) continue;
      const start = Number(match[1]);
      const end = Number(match[2] ?? match[1]);
      for (let number = start; number <= end; number++) {
        const existing = assignments.get(number) ?? [];
        existing.push({ site: row.siteKey, page: pageId, storedPageRequirement, configuration: row.key, field: item.questionFieldKey, reference });
        assignments.set(number, existing);
      }
    }
  }
}

const directReferences = new Set(crosswalk.requirements.flatMap(row => row.sourceReferences).filter(ref => workbookCells.has(ref)));
const bySheet = Object.fromEntries(mcr.sheets.map(({ name, cells }) => [name, {
  extractCells: cells,
  directlyCitedCells: 0,
}]));
for (const reference of directReferences) bySheet[reference.slice(0, reference.lastIndexOf('!'))].directlyCitedCells++;
const drawingEvidence = read('docs/project-review/step1-workbook-drawings.json');
if (drawingEvidence.workbookSha256 !== mcr.sha256) throw new Error('Drawing evidence differs from the captured MCR revision.');

const report = {
  scope: 'Evidence inventory. Retained key matches and citations are leads for review, not verified requirements. Pending entries preserve the archived requirement IDs and their exact source locations.',
  workbook: {
    source: mcr.workbook,
    sha256: mcr.sha256,
    historicalCrosswalk: 'docs/project-review/step1-requirement-crosswalk.json',
    historicalReviewInputs: authored.map(file => `docs/project-review/${file}`),
    drawingAndObjectEvidence: { path: 'docs/project-review/step1-workbook-drawings.json', drawings: drawingEvidence.drawings.length, embeddedObjects: drawingEvidence.embeddedObjects.length },
    sourceMediaFiles: mcr.assets.length,
    sheets: bySheet,
    sites: siteEvidence,
  },
  health: {
    source: health.workbook,
    sha256: health.sha256,
    previewEvidence: 'src/dev/storybook/sourceHealthForms.test.tsx',
    rows: health.questions.map(({ row, form, section }) => ({
      row, form, section,
      status: assignments.has(row) ? 'cited-by-current-assignment' : 'source-preview-scope-unreviewed',
      assignments: assignments.get(row) ?? [],
    })),
  },
};

const destination = 'docs/project-review/source-disposition-evidence.json';
const output = `${JSON.stringify(report, null, 2)}\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(destination, 'utf8') !== output) throw new Error('Source disposition evidence is stale.');
} else writeFileSync(destination, output);
console.log(`${siteEvidence.length} enrolled Sites, ${mcr.sheets.length} MCR sheets, ${health.questions.length} Health rows (${assignments.size} cited by current assignments).`);
