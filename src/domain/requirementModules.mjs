// Both the filesystem reader and Vite supply paths relative to requirements/.
// Keep the compiler's relational tables and the location of each authored row.
function collectRecords(files) {
  const records = {};
  const recordSources = {};
  for (const [path, document] of files) {
    for (const [table, rows] of Object.entries(document)) {
      if (!Array.isArray(rows)) throw new Error(`Expected a record list: ${path}#${table}`);
      const target = records[table] ??= [];
      const sources = recordSources[table] ??= {};
      for (const row of rows) {
        const key = row.key ?? row.id;
        if (!key || Object.hasOwn(sources, key)) throw new Error(`Missing or duplicate record: ${path}#${table}/${key}`);
        sources[key] = `requirements/${path}`;
        target.push(row);
      }
    }
  }
  return { records, recordSources };
}

function orderedRows(rows, key) {
  return rows.sort((a, b) => a.position - b.position).map(({ position, ...row }, index) => {
    if (position !== index) throw new Error(`Missing or duplicate position: ${key}/${index}`);
    return row;
  });
}

// An inventory can span several files. Reject duplicate owners before
// projecting the same flat contract used by the catalog and its readers.
export function mergeInventory(documents) {
  const entries = {};
  for (const [path, document] of Object.entries(documents)) {
    for (const [key, value] of Object.entries(document)) {
      if (Object.hasOwn(entries, key)) throw new Error(`Duplicate inventory entry: ${path}#${key}`);
      entries[key] = value;
    }
  }
  return entries;
}

export function assembleInventory(documents, table) {
  const rows = Object.entries(documents).flatMap(([path, document]) => {
    if (!Array.isArray(document[table])) throw new Error(`Expected a record list: ${path}#${table}`);
    if (table === 'analyticsTags') {
      const page = path.split('analytics/events/').at(-1).split('/')[0].replace(/\.json$/, '');
      if (document[table].some(row => row.pageId !== page)) throw new Error(`Incorrect analytics page: ${path}`);
    }
    return document[table];
  });
  return orderedRows(rows, table);
}

export function assembleFields(documents) {
  const { records, recordSources } = collectRecords(Object.entries(documents));
  const fields = records.fields.sort((a, b) => a.id.localeCompare(b.id));
  return {
    fieldDetails: { fields },
    fieldIds: { fields: fields.map(({ id }) => ({ id })) },
    fieldSources: recordSources.fields,
  };
}

export function assembleContentInventory(documents) {
  const placements = Object.fromEntries(Object.entries(documents).filter(([path]) => !path.endsWith('/exclusions.json')));
  const exclusions = Object.entries(documents).find(([path]) => path.endsWith('/exclusions.json'))?.[1].exclusions;
  if (!Array.isArray(exclusions)) throw new Error('Missing content inventory exclusions');
  return { placements: assembleInventory(placements, 'placements'), exclusions };
}

export function assembleContentBindings(documents) {
  const contentBindings = {};
  const contentBindingSources = {};
  for (const [path, document] of Object.entries(documents)) {
    for (const { key } of document.bindings) {
      if (Object.hasOwn(contentBindingSources, key)) throw new Error(`Duplicate content binding: ${path}#${key}`);
      contentBindingSources[key] = `requirements/${path}`;
    }
  }
  for (const { key, target } of assembleInventory(documents, 'bindings')) contentBindings[key] = target;
  return { contentBindings, contentBindingSources };
}

function attachMappings(records, files, keyField, valueField) {
  if (!files.length) return records;
  const policies = new Map(records.map(row => [row[keyField], row[valueField]]));
  const byPolicy = new Map();
  for (const [path, document] of files) {
    const association = path.split('/').at(-1).replace(/\.json$/, '');
    for (const [key, rows] of Object.entries(document.mappings)) {
      const policy = policies.get(key);
      if (!policy || policy.mappings || !Array.isArray(rows) || !rows.length ||
          rows.some(row => row.when?.associationKey !== association)) {
        throw new Error(`Invalid association mappings: ${path}#${key}`);
      }
      const mappings = byPolicy.get(key) ?? [];
      mappings.push(...rows);
      byPolicy.set(key, mappings);
    }
  }
  return records.map(row => {
    const key = row[keyField];
    const mappings = byPolicy.get(key);
    if (!mappings) return row;
    // Each snapshot retains its own Association rows and original order.
    return { ...row, [valueField]: { ...row[valueField], mappings: orderedRows(mappings, key) } };
  });
}

function attachEvidence(decisions, files, mappings) {
  const byDecision = new Map();
  for (const [path, { decisionKey, owners }] of files) {
    const decision = decisions.approved?.find(row => row.key === decisionKey);
    if (!decision || decision.value.owners || !Array.isArray(owners) || !owners.length) {
      throw new Error(`Invalid decision evidence: ${path}#${decisionKey}`);
    }
    const evidence = byDecision.get(decision) ?? [];
    evidence.push(...owners);
    byDecision.set(decision, evidence);
  }
  for (const [decision, owners] of byDecision) {
    const ordered = attachMappings(orderedRows(owners, decision.key), mappings, 'key', 'reviewedValue');
    decisions.approved[decisions.approved.indexOf(decision)] = { ...decision, value: { ...decision.value, owners: ordered } };
  }
}

function readOwner(files, base, site) {
  const under = folder => files.filter(([path]) => path.startsWith(`${base}/${folder}/`));
  const root = name => files.find(([path]) => path === `${base}/${name}.json`)?.[1];
  const products = root('coverage/products');
  if (!products || Object.hasOwn(products, 'catalog')) throw new Error(`Expected product modules under ${base}/coverage/products/`);
  const reviewFiles = under('configurations/defaults/review');
  const applicationFiles = files.filter(([path]) => {
    if (!path.startsWith(`${base}/`)) return false;
    const relative = path.slice(base.length + 1);
    const separateModule = /^(coverage|fields|pages)\//.test(relative);
    const supported = /^(coverage\/(products|assignments|policies)\.json|fields\/overrides\.json|pages\/[^/]+\.json)$/.test(relative)
      || relative.startsWith('coverage/products/');
    if (site && (!relative.includes('/') || (separateModule && !supported))) {
      throw new Error(`Unexpected module: ${path}`);
    }
    return !/^(coverage|rules\/decisions|configurations\/defaults\/review|fields|pages)\//.test(relative)
      && !['application.json', 'overview/site.json', 'configurations/eligibility.json', 'configurations/prototype-handoffs.json'].includes(relative);
  });
  const application = site ? { site } : root('application');
  if (site) {
    const identity = root('overview/site');
    if (identity?.key !== site || identity.id !== site) throw new Error(`Invalid Site identity: ${base}/overview/site.json`);
    applicationFiles.unshift([`${base}/overview/site.json`, { sites: [identity] }]);
  } else {
    applicationFiles.unshift([`${base}/application.json`, application.records]);
  }
  const assembled = collectRecords(applicationFiles);
  if (reviewFiles.length) {
    const policy = assembled.records.configurationValues.find(row => row.configurationKey === 'shared.review-policy');
    if (site || !policy) throw new Error(`Invalid review policy modules: ${base}`);
    const value = mergeInventory({ policy: policy.value, ...Object.fromEntries(reviewFiles) });
    assembled.records.configurationValues[assembled.records.configurationValues.indexOf(policy)] = { ...policy, value };
  }
  const productFiles = under('coverage/products');
  const { records: catalog, recordSources } = collectRecords(productFiles.filter(([path]) => !path.includes('/mappings/')));
  catalog.configurationValues = attachMappings(catalog.configurationValues, under('coverage/products/mappings'), 'configurationKey', 'value');
  const decisionFiles = under('rules/decisions');
  const authoredDecisions = decisionFiles.filter(([path]) => !path.includes('/evidence/') && !path.includes('/mappings/'));
  const { records: decisions, recordSources: decisionSources } = collectRecords(authoredDecisions);
  attachEvidence(decisions, under('rules/decisions/evidence'), under('rules/decisions/mappings/evidence'));
  const provisionalMappings = under('rules/decisions/mappings/provisional');
  if (provisionalMappings.length) {
    const values = attachMappings(decisions.provisional.map(row => ({ ...row.value, key: row.key })), provisionalMappings, 'key', 'selected');
    decisions.provisional = decisions.provisional.map((row, index) => ({ ...row, value: { ...row.value, selected: values[index].selected } }));
  }
  for (const [group, rows] of Object.entries(decisions)) {
    decisions[group] = rows.map(row => ({
      ...row,
      sourceReference: [recordSource({ recordSources: decisionSources }, group, row), row.sourceReference].filter(Boolean).join('; '),
    }));
  }
  return {
    application: { ...application, ...assembled },
    products: { ...products, catalog, recordSources },
    decisions: site ? { site, ...decisions } : decisions,
  };
}

export function assembleRequirementModules(documents) {
  const files = Object.entries(documents).filter(([path]) => {
    if (path.startsWith('sites/')) return true;
    if (/^global\/[^/]+\.json$/.test(path) && !['application', 'express', 'navigation', 'recovery'].some(name => path === `global/${name}.json`)) {
      throw new Error(`Unexpected module: ${path}`);
    }
    return /^global\/(application|coverage\/products|flows\/assignments|emails\/templates|content\/(documents|records))\.json$/.test(path)
      || /^global\/(coverage\/products|configurations\/(definitions|defaults)|flows\/definitions|rules\/(records|decisions))\//.test(path);
  }).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
  const global = readOwner(files, 'global');
  const siteApplication = {}, siteProducts = {}, siteDecisions = {};
  const sites = new Set(files.filter(([path]) => path.startsWith('sites/')).map(([path]) => path.split('/')[1]).sort());
  for (const site of sites) {
    const owner = readOwner(files, `sites/${site}`, site);
    siteApplication[site] = owner.application;
    siteProducts[site] = owner.products;
    if (Object.keys(owner.decisions).length > 1) siteDecisions[site] = owner.decisions;
  }
  return { ...global, siteApplication, siteProducts, siteDecisions };
}

/** Synthetic records and in-memory draft additions have no authored file. */
export function recordSource(document, table, record, resolved = record) {
  const key = record.key ?? record.id;
  const file = document.recordSources?.[table]?.[key];
  return file ? `${file}#${table}/${resolved.key ?? resolved.id}` : undefined;
}
