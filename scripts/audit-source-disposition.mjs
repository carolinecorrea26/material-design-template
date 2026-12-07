// Indexes retained review evidence against current Site and questionnaire assignments.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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
const workbookCells = new Map(mcr.cells.map(cell => [`${cell.sheet}!${cell.cell}`, cell]));
const reconciliationFile = 'docs/project-review/workbook-reconciliation.json';
const reconciliation = read(reconciliationFile);
if (reconciliation.schemaVersion !== 1 || reconciliation.workbookSha256 !== mcr.sha256) throw new Error('The current reconciliation must use schema 1 and cite the captured MCR revision.');
const statuses = ['matched', 'prototype-override', 'planned', 'unresolved', 'reference'];
const siteKeys = new Set(data.sites.map(site => site.key));
const currentReferences = new Set();
const populated = ({ value, comment, hyperlink }) => Boolean(comment || hyperlink || value !== null && String(value).trim());

function verifyClauses(clauses, site, referenced) {
  const context = site ?? 'shared workbook tabs';
  const ids = new Set();
  const dispositions = Object.fromEntries(statuses.map(status => [status, 0]));
  for (const { id, source, status, summary, owners = [], checks = [] } of clauses) {
    if (!id || ids.has(id) || !statuses.includes(status) || !summary?.trim() || !source?.length) throw new Error(`Invalid workbook clause: ${context}/${id}`);
    if ((status === 'matched' || status === 'prototype-override') && (!owners.length || !checks.length)) throw new Error(`Missing owner or test evidence: ${context}/${id}`);
    ids.add(id);
    dispositions[status]++;
    for (const ref of source) {
      const cell = workbookCells.get(ref);
      if (!cell || !populated(cell)) throw new Error(`Missing workbook source: ${context}/${id}/${ref}`);
      referenced.add(ref);
    }
    for (const { scope = 'site', site: ownerSite = site, file, path, keys = [] } of owners) {
      const ownerRoot = scope === 'global' ? 'requirements/global' : scope === 'site' && siteKeys.has(ownerSite) ? `requirements/parked/sites/${ownerSite}` : null;
      if (!ownerRoot) throw new Error(`Invalid owner scope: ${context}/${id}/${scope}`);
      const value = path.reduce((parent, segment) => parent?.[segment], read(`${ownerRoot}/${file}`));
      if (value === undefined || keys.some(key => !Array.isArray(value) || !value.some(item => (item.key ?? item.id) === key))) throw new Error(`Missing authored owner: ${context}/${id}/${file}#${path.join('/')}`);
    }
    for (const check of checks) if (!existsSync(check)) throw new Error(`Missing reconciliation test: ${check}`);
  }
  return dispositions;
}

const batches = new Map();
for (const { site, mainRows, clauses, unmappedProducts = [] } of reconciliation.batches) {
  const identity = data.sites.find(row => row.key === site);
  if (!identity || batches.has(site)) throw new Error(`Invalid reconciliation Site: ${site}`);
  const siteRoot = `requirements/parked/sites/${site}`;
  const products = read(`${siteRoot}/products.json`);
  const activeProducts = data.siteProducts.filter(row => row.enabled && row.siteId === identity.id);
  const identifiers = [];
  const rows = new Set();
  const referenced = new Set();
  for (const { row, product, planned, authority } of mainRows) {
    if (rows.has(row) || Boolean(product) === Boolean(planned) || authority !== undefined && (authority !== 'provisional' || !product)) throw new Error(`Invalid Main mapping: ${site}/${row}`);
    rows.add(row);
    const source = ['D', 'E', 'F', 'G'].map(column => `Main!${column}${row}`);
    const [label, gNumber, situs, planCode] = source.map(key => workbookCells.get(key)?.value);
    const gNumberText = String(gNumber);
    const gNumbers = [...gNumberText.matchAll(/\bG-\d{4,5}-\d+\b/g)];
    const primaryPlan = /^(\d+(?:-[a-z0-9]+)?)(?:\s+\([^()]+\))?$/i.exec(String(planCode).trim())?.[1];
    if (!label || !gNumbers.length || !primaryPlan) throw new Error(`Missing Main identifiers: ${site}/${row}`);
    const portalDummy = gNumbers.length === 2 && /\bdummy\s+number\s+for\s+Portal\b/i.test(gNumberText.slice(gNumbers[0].index + gNumbers[0][0].length, gNumbers[1].index)) ? gNumbers[1][0] : undefined;
    if (gNumbers.length > 1 && !portalDummy) throw new Error(`Ambiguous Main G number: ${site}/${row}`);
    const roleValues = { gNumber: portalDummy ?? gNumbers[0][0], planCode: primaryPlan };
    if (product) {
      const assignment = activeProducts.find(item => item.productKey === product);
      if (!assignment || identifiers.some(item => item.product === product)) throw new Error(`Missing or repeated current offering: ${site}/${product}`);
      for (const [kind, value] of Object.entries(roleValues)) {
        const authored = products.catalog.productIdentifiers.find(id => id.productKey === product && id.kind === kind);
        const compiled = data.productIdentifiers.find(id => id.siteKey === site && id.productKey === product && id.kind === kind);
        if (authored?.definition.primary !== value || compiled?.definition.primary !== value) throw new Error(`Main identifier mismatch: ${site}/${row}/${kind}`);
      }
      const hasSitus = /^[A-Z]{2}$/.test(situs);
      if (hasSitus) {
        const situsDefinition = data.configurationDefinitions.find(({ definition: { target } }) => target?.kind === 'product-presentation' && target.productKey === product && target.property === 'groupPolicySitus');
        const compiledSitus = data.configurationValues.find(item => item.siteKey === site && item.configurationKey === situsDefinition?.key);
        if (products.products?.[product]?.groupPolicySitus !== situs || compiledSitus?.value !== situs) throw new Error(`Main group policy situs mismatch: ${site}/${row}`);
      }
      const identifierSource = hasSitus ? source : source.filter(ref => ref !== `Main!F${row}`);
      for (const ref of identifierSource.slice(1)) referenced.add(ref);
      identifiers.push({ row, product, source: identifierSource, compiledAssignment: assignment.key, storedPrimary: roleValues, ...(authority && { authority }), ...(hasSitus && { groupPolicySitus: situs }), ...(portalDummy && { workbookPortalDummy: portalDummy }) });
    } else {
      if (!products.plannedRequirements?.some(record => record.id === planned && record.status === 'planned')) throw new Error(`Planned product requirement is missing: ${site}/${planned}`);
      identifiers.push({ row, planned, source });
    }
  }
  const productsWithDisposition = new Set(identifiers.filter(row => row.product).map(row => row.product));
  for (const { product, clause } of unmappedProducts) {
    if (productsWithDisposition.has(product) || !activeProducts.some(row => row.productKey === product) || !clauses.some(row => row.id === clause && row.status === 'unresolved')) throw new Error(`Invalid unmapped offering: ${site}/${product}`);
    productsWithDisposition.add(product);
  }
  if (activeProducts.length !== productsWithDisposition.size) throw new Error(`Unreconciled current offering identities: ${site}`);

  const dispositions = verifyClauses(clauses, site, referenced);
  for (const ref of referenced) currentReferences.add(ref);
  const mainCells = mcr.cells.filter(record => {
    const { sheet, cell } = record;
    const parts = /^([A-Z]+)(\d+)$/.exec(cell);
    const column = parts?.[1];
    return sheet === 'Main' && rows.has(Number(parts?.[2])) && /^(?:[A-Z]|A[A-H])$/.test(column ?? '') && populated(record);
  }).map(cell => `Main!${cell.cell}`);
  batches.set(site, { identifiers, ...(unmappedProducts.length && { unmappedProducts }), clauses: clauses.length, dispositions, referencedMainCells: mainCells.filter(ref => referenced.has(ref)).length, remainingMainCells: mainCells.filter(ref => !referenced.has(ref)) });
}
const sharedClauses = reconciliation.sharedClauses ?? [];
const sharedDispositions = verifyClauses(sharedClauses, undefined, currentReferences);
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
    ...(batches.has(key) && { reconciliation: batches.get(key) }),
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
  populatedCells: 0,
  directlyCitedCells: 0,
  currentReconciliationCells: 0,
}]));
for (const reference of directReferences) bySheet[reference.slice(0, reference.lastIndexOf('!'))].directlyCitedCells++;
for (const record of mcr.cells) if (populated(record)) bySheet[record.sheet].populatedCells++;
for (const reference of currentReferences) bySheet[workbookCells.get(reference).sheet].currentReconciliationCells++;
const drawingEvidence = read('docs/project-review/step1-workbook-drawings.json');
if (drawingEvidence.workbookSha256 !== mcr.sha256) throw new Error('Drawing evidence differs from the captured MCR revision.');

const report = {
  scope: 'Evidence inventory. Retained key matches and citations are leads for review, not verified requirements. Pending entries preserve the archived requirement IDs and their exact source locations.',
  workbook: {
    source: mcr.workbook,
    sha256: mcr.sha256,
    historicalCrosswalk: 'docs/project-review/step1-requirement-crosswalk.json',
    currentReconciliation: reconciliationFile,
    sharedReconciliation: { clauses: sharedClauses.length, dispositions: sharedDispositions },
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
