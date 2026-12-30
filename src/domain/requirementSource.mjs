import {
  assembleContentBindings, assembleContentInventory, assembleFields, assembleInventory,
  assembleRequirementModules, mergeInventory,
} from './requirementModules.mjs';

// The two adapters supply JSON documents keyed by their path under requirements/.
function inventory(documents, folder) {
  const base = `global/${folder}`;
  if (Object.hasOwn(documents, `${base}.json`)) throw new Error(`Unexpected module: ${base}.json`);
  return Object.fromEntries(Object.entries(documents).filter(([path]) => path.startsWith(`${base}/`)));
}

export function assembleGlobalInventories(documents) {
  return {
    ...assembleFields(inventory(documents, 'fields/definitions')),
    optionLists: mergeInventory(inventory(documents, 'fields/options')),
    components: assembleInventory(inventory(documents, 'components/registrations'), 'components'),
    contentInventory: assembleContentInventory(inventory(documents, 'content/inventory')),
    ...assembleContentBindings(inventory(documents, 'content/bindings')),
  };
}

function assembleSiteFields(documents, siteApplication) {
  const sites = {};
  const sitePages = {};
  for (const site of Object.keys(siteApplication)) {
    const path = `sites/${site}/fields/overrides.json`;
    const overrides = Object.hasOwn(documents, path) ? documents[path] : { fields: {} };
    if (!overrides?.fields || typeof overrides.fields !== 'object' || Array.isArray(overrides.fields)) {
      throw new Error(`Invalid site field overrides: ${path}`);
    }
    sites[site] = overrides;
    sitePages[site] = {};
  }
  for (const [path, page] of Object.entries(documents)) {
    const match = path.match(/^sites\/([^/]+)\/pages\/([^/]+)\.json$/);
    if (match) sitePages[match[1]][match[2]] = page;
  }
  return { sites, sitePages };
}

export function assembleRequirementSource(documents) {
  const modules = assembleRequirementModules(documents);
  const { fieldIds, fieldDetails, fieldSources, optionLists, ...inventories } = assembleGlobalInventories(documents);
  const global = name => documents[`global/${name}.json`];
  const files = folder => Object.entries(documents).filter(([path]) =>
    path.startsWith(`global/${folder}/`) && !path.slice(`global/${folder}/`.length).includes('/'));
  const values = folder => files(folder).map(([, document]) => document);
  const siteValues = name => Object.fromEntries(Object.keys(modules.siteApplication)
    .filter(site => Object.hasOwn(documents, `sites/${site}/${name}.json`))
    .map(site => [site, documents[`sites/${site}/${name}.json`]]));
  const wording = files('content/wording');
  const pages = values('pages/definitions');
  return {
    ...modules,
    ...inventories,
    fields: {
      fieldIds, fieldDetails, fieldSources, optionLists,
      ...assembleSiteFields(documents, modules.siteApplication),
      mappings: [...values('fields/placements/components'), ...values('fields/placements/pages')],
      pageMappings: Object.fromEntries(pages.filter(page => page.fieldMapping).map(page => [page.page, page.fieldMapping])),
    },
    pages: Object.fromEntries(pages.filter(page => page.definition && page.layout).map(page => [page.page, page])),
    pageDefaults: global('pages/defaults'),
    sectionOrders: Object.fromEntries(values('pages/sections').map(mapping => [mapping.page, mapping.sections])),
    content: mergeInventory(Object.fromEntries(wording)),
    contentSources: Object.fromEntries(wording.flatMap(([path, document]) => Object.keys(document).map(key => [key, `requirements/${path}`]))),
    contentReferences: global('content/references'),
    configurations: values('configurations/settings').flatMap(file => file.configurations),
    configurationBindings: global('configurations/bindings'),
    rules: values('rules').flatMap(file => file.rules),
    workflows: values('flows/workflows').flatMap(file => file.workflows),
    recovery: global('recovery'),
    verification: global('prototype-fixtures/verification'),
    prototypeHandoffs: global('prototype-fixtures/handoffs'),
    sitePrototypeHandoffs: siteValues('configurations/prototype-handoffs'),
    coverageQuestions: global('coverage/questions'),
    siteCoveragePolicies: siteValues('coverage/policies'),
    siteCoverage: siteValues('coverage/assignments'),
    siteEligibility: siteValues('configurations/eligibility'),
  };
}
